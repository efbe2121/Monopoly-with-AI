#!/usr/bin/env python3
"""Monopoly simulator (classic rules, simplified) with personality-driven AI agents.

Personalities (reserve_floor, favored_colors, behaviours) are loaded from
monopoly_personalities.json. The free-text 'behaviours' are translated into numeric
heuristics in PARAMS below; Board Talk is flavor text only.

Usage:
  python monopoly_sim.py game  SEED "The Shark" "The Actuary" ...   # narrated game
  python monopoly_sim.py tourney N_GAMES [TABLE_SIZE] [SEED]        # win-rate tournament
"""
import json, os, random, sys
from collections import defaultdict

# ----------------------------------------------------------------- board
def sq(name, kind, group=None, price=0, rents=None, hc=0, amt=0):
    return dict(name=name, kind=kind, group=group, price=price, rents=rents, hc=hc, amt=amt)

B = [
    sq("Go", "go"),
    sq("Mediterranean Avenue", "prop", "brown", 60, [2, 10, 30, 90, 160, 250], 50),
    sq("Community Chest", "cc"),
    sq("Baltic Avenue", "prop", "brown", 60, [4, 20, 60, 180, 320, 450], 50),
    sq("Income Tax", "tax", amt=200),
    sq("Reading Railroad", "rr", "railroad", 200),
    sq("Oriental Avenue", "prop", "lightblue", 100, [6, 30, 90, 270, 400, 550], 50),
    sq("Chance", "chance"),
    sq("Vermont Avenue", "prop", "lightblue", 100, [6, 30, 90, 270, 400, 550], 50),
    sq("Connecticut Avenue", "prop", "lightblue", 120, [8, 40, 100, 300, 450, 600], 50),
    sq("Jail / Just Visiting", "jail"),
    sq("St. Charles Place", "prop", "pink", 140, [10, 50, 150, 450, 625, 750], 100),
    sq("Electric Company", "util", "utility", 150),
    sq("States Avenue", "prop", "pink", 140, [10, 50, 150, 450, 625, 750], 100),
    sq("Virginia Avenue", "prop", "pink", 160, [12, 60, 180, 500, 700, 900], 100),
    sq("Pennsylvania Railroad", "rr", "railroad", 200),
    sq("St. James Place", "prop", "orange", 180, [14, 70, 200, 550, 750, 950], 100),
    sq("Community Chest", "cc"),
    sq("Tennessee Avenue", "prop", "orange", 180, [14, 70, 200, 550, 750, 950], 100),
    sq("New York Avenue", "prop", "orange", 200, [16, 80, 220, 600, 800, 1000], 100),
    sq("Free Parking", "free"),
    sq("Kentucky Avenue", "prop", "red", 220, [18, 90, 250, 700, 875, 1050], 150),
    sq("Chance", "chance"),
    sq("Indiana Avenue", "prop", "red", 220, [18, 90, 250, 700, 875, 1050], 150),
    sq("Illinois Avenue", "prop", "red", 240, [20, 100, 300, 750, 925, 1100], 150),
    sq("B&O Railroad", "rr", "railroad", 200),
    sq("Atlantic Avenue", "prop", "yellow", 260, [22, 110, 330, 800, 975, 1150], 150),
    sq("Ventnor Avenue", "prop", "yellow", 260, [22, 110, 330, 800, 975, 1150], 150),
    sq("Water Works", "util", "utility", 150),
    sq("Marvin Gardens", "prop", "yellow", 280, [24, 120, 360, 850, 1025, 1200], 150),
    sq("Go To Jail", "gotojail"),
    sq("Pacific Avenue", "prop", "green", 300, [26, 130, 390, 900, 1100, 1275], 200),
    sq("North Carolina Avenue", "prop", "green", 300, [26, 130, 390, 900, 1100, 1275], 200),
    sq("Community Chest", "cc"),
    sq("Pennsylvania Avenue", "prop", "green", 320, [28, 150, 450, 1000, 1200, 1400], 200),
    sq("Short Line Railroad", "rr", "railroad", 200),
    sq("Chance", "chance"),
    sq("Park Place", "prop", "darkblue", 350, [35, 175, 500, 1100, 1300, 1500], 200),
    sq("Luxury Tax", "tax", amt=100),
    sq("Boardwalk", "prop", "darkblue", 400, [50, 200, 600, 1400, 1700, 2000], 200),
]
GROUPS = defaultdict(list)
for _i, _s in enumerate(B):
    if _s["group"]:
        GROUPS[_s["group"]].append(_i)
COLOR = [g for g in GROUPS if g not in ("railroad", "utility")]
SUMP = {g: sum(B[i]["price"] for i in GROUPS[g]) for g in GROUPS}
W = dict(brown=.6, lightblue=.8, pink=.9, orange=1.25, red=1.2, yellow=1.1, green=1.05, darkblue=.95)
MONO = 1.0

# ----------------------------------------------------------------- personalities -> numbers
DEFAULT = dict(auc_mult=.95, auc_fav=.2, build_mult=.5, max_house=5, tm=.05, deny=.8, trade_prop=.5,
               share=.35, noise=.1, fav_floor_mult=.5, complete_mult=1.0, jail="normal")
PARAMS = {
    "The Shark": dict(auc_mult=1.05, auc_fav=.3, build_mult=.0, tm=.10, deny=1.3, share=.2, fav_floor_mult=.3),
    "The Actuary": dict(noise=0, tm=.10, build_mult=.6, auc_mult=.85, share=.4, auc_fav=.1),
    "The Wildcard": dict(noise=.3, tm=0.0, trade_prop=.8, auc_fav=.35, fav_floor_mult=.2, deny=.6),
    "The Landlord": dict(build_mult=.3, tm=-.02, trade_prop=.8, complete_mult=1.2, deny=.6, auc_fav=.3),
    "The Miser": dict(auc_mult=.55, auc_fav=.1, tm=.3, trade_prop=.2, build_mult=1.0, deny=1.5, noise=.05,
                      share=.2, fav_floor_mult=1.0),
    "The Cartel Boss": dict(poison=True, max_house=4, deny=1.5, tm=.1, share=.25),
    "The Vulture": dict(vulture=True, build_mult=.9, tm=.1, deny=1.0),
    "The Silver-Tongued Broker": dict(broker=True, persuade=.08, trade_prop=.9, share=.45, deny=.6),
    "The Contrarian": dict(contrarian=True, noise=.3, tm=-.1),
    "The Auction Sniper": dict(buy_style="auction", auc_mult=.8, deny=1.0, tm=.08),
    "The Jail Strategist": dict(jail="strategic"),
    "The Completionist": dict(complete_mult=1.6, tm=-.05, trade_prop=.9, deny=.5, auc_fav=.3, completionist=True),
    "The Leveraged Financier": dict(leverage=True, auc_mult=1.1, build_mult=.3, noise=.15),
    "The Kingmaker": dict(kingmaker=True, tm=.08, deny=1.0, share=.4),
    "The Endgame Closer": dict(endgame=True, build_mult=.8, deny=1.0, tm=.08),
    "The Grudge Keeper": dict(grudge=True, tm=.06, deny=.9),
    "The Chameleon": dict(chameleon=True),
    "The Diplomat": dict(diplomat=True, share=.45, tm=.02, trade_prop=.7, deny=.7),
    "The Momentum Player": dict(momentum=True, noise=.15),
    "The Game Theorist": dict(noise=0, share=.45, tm=0.0, deny=.8, auc_mult=.75, trade_prop=.8),
}

QUOTES = {
    "The Shark": ("Pay up. Time is money.", "I'll be back. I always am."),
    "The Actuary": ("The expected value was in my favor.", "A statistical outlier. Regrettable."),
    "The Wildcard": ("Spin the wheel, baby!", "Ha! Worth the ride."),
    "The Landlord": ("Rent's due, neighbor.", "The building inspector got me."),
    "The Miser": ("Every penny counts, and now I have yours.", "I... hoarded the wrong things."),
    "The Cartel Boss": ("A small protection fee. Nothing personal.", "Even families fall."),
    "The Vulture": ("So sorry for your troubles. Truly.", "Hm. Not all carrion is fresh."),
    "The Silver-Tongued Broker": ("Always a pleasure doing business, friend.", "Remember who was nice to you."),
    "The Contrarian": ("Obviously the right move.", "Predictably unpredictable."),
    "The Auction Sniper": ("My maximum bid was reasonable.", "Over budget. I do not chase."),
    "The Jail Strategist": ("Nice view from in here.", "Even the best cell has a limit."),
    "The Completionist": ("The set is whole at last.", "One property short. Always one short."),
    "The Leveraged Financier": ("Leverage works.", "The margin call came early."),
    "The Kingmaker": ("Balance is restored.", "I made a king and forgot the crown."),
    "The Endgame Closer": ("Now, the finishing move.", "Too early. I was too early."),
    "The Grudge Keeper": ("You remember turn 14. I do.", "The ledger is... closed."),
    "The Chameleon": ("Whatever works.", "I copied the wrong leader."),
    "The Diplomat": ("In the interest of mutual prosperity.", "Treaties don't pay rent."),
    "The Momentum Player": ("I'M ON FIRE!", "It was going so well."),
    "The Game Theorist": ("The equilibrium favors me.", "Suboptimal. Noted."),
}


def load_cfg(path=None):
    path = path or os.path.join(os.path.dirname(os.path.abspath(__file__)), "monopoly_personalities.json")
    data = json.load(open(path))
    cfg = {}
    for name, d in data.items():
        c = dict(DEFAULT)
        c.update(PARAMS.get(name, {}))
        c.update(d.get("sim_params", {}))   # optional per-personality overrides stored in the JSON
        c.update(name=name, floor=d["reserve_floor"], fav=set(d["favored_colors"]),
                 difficulty=d.get("difficulty_level"))
        cfg[name] = c
    return cfg


class Player:
    def __init__(s, pid, name, cfg):
        s.id, s.name, s.cfg = pid, name, cfg
        s.cash, s.pos, s.props = 1500, 0, set()
        s.injail, s.jt, s.cards = False, 0, []
        s.bankrupt, s.turns = False, 0
        s.nwh, s.floor_adj, s.fav_override, s.style = [], 0, None, {}
        s.ledger, s.targets, s.mood = defaultdict(float), [], "steady"


class Game:
    def __init__(s, names, CFG, rng, verbose=False, rules=None):
        s.rules = dict(start_cash=1500, houses=32, hotels=12, fp_bonus=0)
        s.rules.update(rules or {})
        s.rng, s.verbose, s.logs = rng, verbose, []
        s.players = [Player(i, n, CFG[n]) for i, n in enumerate(names)]
        for _p in s.players: _p.cash = s.rules["start_cash"]
        s.owner, s.houses, s.mort = [None] * 40, [0] * 40, [False] * 40
        s.houses_left, s.hotels_left = s.rules["houses"], s.rules["hotels"]
        s.ch, s.cc = list(range(16)), list(range(16))
        rng.shuffle(s.ch); rng.shuffle(s.cc)
        s.rnd, s.order, s.cool, s.pacts = 0, [], {}, set()

    # ------------------------------------------------------------ helpers
    def ev(s, p, txt, quote=None):
        if s.verbose:
            q = ""
            if quote is not None and s.rng.random() < .6:
                q = '  "%s"' % QUOTES[p.name][quote]
            s.logs.append("[R%03d] %s: %s%s" % (s.rnd, p.name, txt, q))

    def active(s): return [p for p in s.players if not p.bankrupt]
    def fav(s, p): return p.fav_override or p.cfg["fav"]
    def cv(s, p, k): return p.style.get(k, p.cfg[k])

    def floor(s, p):
        f = p.cfg["floor"] + p.floor_adj
        if p.cfg.get("momentum"):
            f = max(75, f - 100) if p.mood == "hot" else (75 if p.mood == "tilt" else f)
        return max(50, f)

    def owns_all(s, pid, g): return all(s.owner[i] == pid for i in GROUPS[g])

    def group_built(s, g): return any(s.houses[i] for i in GROUPS[g])

    def nw(s, p):
        t = p.cash
        for i in p.props:
            t += B[i]["price"] // 2 if s.mort[i] else B[i]["price"]
            t += s.houses[i] * B[i]["hc"]
        return t

    def leader(s):
        best, bv = None, -1
        for p in s.active():
            v = s.nw(p) + 300 * sum(1 for g in COLOR if s.owns_all(p.id, g))
            if v > bv: best, bv = p, v
        return best

    # ------------------------------------------------------------ money
    def pay(s, p, amt, cred):
        if amt <= 0: return True
        if p.cash < amt: s.raise_cash(p, amt)
        if p.cash >= amt:
            p.cash -= amt
            if cred: cred.cash += amt
            return True
        s.bankrupt(p, cred)
        return False

    def keep_value(s, p, i):
        g = B[i]["group"]
        k = sum(1 for j in GROUPS[g] if s.owner[j] == p.id)
        return B[i]["price"] * (1.3 if g in s.fav(p) else 1) + 150 * (k - 1)

    def mortgage(s, p, i):
        s.mort[i] = True
        p.cash += B[i]["price"] // 2

    def raise_cash(s, p, need):
        while p.cash < need:
            non = [i for i in p.props if not s.mort[i] and not s.group_built(B[i]["group"])
                   and not s.owns_all(p.id, B[i]["group"])]
            if non:
                s.mortgage(p, min(non, key=lambda i: s.keep_value(p, i))); continue
            if s.sell_house(p): continue
            rest = [i for i in p.props if not s.mort[i] and not s.group_built(B[i]["group"])]
            if rest:
                s.mortgage(p, min(rest, key=lambda i: s.keep_value(p, i))); continue
            break

    def sell_house(s, p):
        groups = [g for g in COLOR if s.owns_all(p.id, g) and s.group_built(g)]
        if not groups: return False
        g = min(groups, key=lambda g: B[GROUPS[g][0]]["hc"])
        i = max(GROUPS[g], key=lambda j: s.houses[j])
        hc = B[i]["hc"]
        if s.houses[i] == 5:
            if s.houses_left >= 4:
                s.houses[i] = 4; s.hotels_left += 1; s.houses_left -= 4; p.cash += hc // 2
            else:
                s.houses[i] = 0; s.hotels_left += 1; p.cash += 5 * hc // 2
        else:
            s.houses[i] -= 1; s.houses_left += 1; p.cash += hc // 2
        return True

    def mortgage_for(s, p, target):
        cand = [i for i in p.props if not s.mort[i] and not s.group_built(B[i]["group"])
                and not s.owns_all(p.id, B[i]["group"])]
        if p.cash + sum(B[i]["price"] // 2 for i in cand) < target: return False
        for i in sorted(cand, key=lambda i: s.keep_value(p, i)):
            if p.cash >= target: break
            s.mortgage(p, i)
        return p.cash >= target

    def bankrupt(s, p, cred):
        p.bankrupt = True
        p.out_round = s.rnd
        s.order.append(p)
        s.ev(p, "goes BANKRUPT" + (" to %s" % cred.name if cred else " to the bank"), 1)
        props = list(p.props)
        if cred:
            cred.cash += p.cash
            for i in props:
                s.owner[i] = cred.id; cred.props.add(i)
                if s.mort[i]:
                    fee = int(B[i]["price"] * .05)
                    if cred.cash >= fee: cred.cash -= fee
            cred.cards += p.cards
        else:
            for i in props:
                s.owner[i] = None; s.mort[i] = False
        p.cash, p.props, p.cards = 0, set(), []
        for i in props:
            if s.houses[i]: s.houses[i] = 0
        if not cred and len(s.active()) > 1:
            for i in props: s.auction(i)

    # ------------------------------------------------------------ valuation / bidding
    def completes(s, p, i):
        g = B[i]["group"]
        return g in COLOR and all(s.owner[j] == p.id or j == i for j in GROUPS[g])

    def opp_blocks(s, p, i):
        """True if some opponent owns every other lot of the group (so buying i denies them)."""
        g = B[i]["group"]
        if g not in COLOR: return None
        for o in s.active():
            if o is not p and all(s.owner[j] == o.id for j in GROUPS[g] if j != i):
                return o
        return None

    def should_buy(s, p, i):
        cfg, sqr = p.cfg, B[i]
        price, g, fl = sqr["price"], sqr["group"], s.floor(p)
        fav, comp, blk = g in s.fav(p), s.completes(p, i), s.opp_blocks(p, i)
        if cfg.get("buy_style") == "auction":
            return comp and p.cash - price >= fl * .5
        if cfg.get("contrarian") and not comp and s.rng.random() < .5: return False
        if p.cash < price:
            if cfg.get("leverage") and (comp or fav):
                return s.mortgage_for(p, price + 125) and p.cash >= price
            return False
        if comp: return p.cash - price >= min(fl, 150) * .5
        if cfg.get("poison") and g in COLOR:
            if any(s.owner[j] not in (None, p.id) and g in s.fav(s.players[s.owner[j]]) for j in GROUPS[g]):
                return p.cash - price >= fl * .6
        if blk and (cfg.get("kingmaker") or s.rng.random() < .5):
            return p.cash - price >= fl * .4
        if cfg.get("completionist") and g in p.targets: return p.cash - price >= fl * .4
        if fav: return p.cash - price >= fl * cfg["fav_floor_mult"]
        return p.cash - price >= fl

    def bid_cap(s, p, i):
        cfg, sqr = p.cfg, B[i]
        price, g = sqr["price"], sqr["group"]
        cap = price * s.cv(p, "auc_mult")
        if g in s.fav(p): cap += price * cfg["auc_fav"]
        n = len(GROUPS[g]); k = sum(1 for j in GROUPS[g] if s.owner[j] == p.id)
        if sqr["kind"] == "prop":
            if k == n - 1: cap += .5 * MONO * W[g] * SUMP[g] * cfg["complete_mult"]
            elif k >= 1: cap += price * .15 * k
            if k == 0:
                o = s.opp_blocks(p, i)
                if o: cap += cfg["deny"] * .35 * MONO * W[g] * SUMP[g]
                if cfg.get("kingmaker") and o is s.leader(): cap = max(cap, 1.5 * price)
        else:
            cap += price * .2 * k
        if cfg.get("contrarian") and s.rng.random() < .7: cap = max(cap, price * 1.1)
        if cfg.get("grudge") and any(p.ledger[o.id] < -1.5 and any(s.owner[j] == o.id for j in GROUPS[g])
                                      for o in s.active() if o is not p): cap *= 1.3
        if cfg.get("momentum"): cap *= {"hot": 1.2, "tilt": 1.15}.get(p.mood, 1)
        cap = min(cap, price * 3.5) * (1 + s.rng.gauss(0, cfg["noise"]))
        liq = s.floor(p) * (.2 if cfg.get("leverage") else .4)
        return min(cap, p.cash - liq) if not s.completes(p, i) else min(cap, p.cash - 30)

    def give_prop(s, p, i, price):
        p.cash -= price; p.props.add(i); s.owner[i] = p.id

    def auction(s, i):
        bids = sorted(((max(0, min(s.bid_cap(q, i), q.cash)) + s.rng.random() * .01, q) for q in s.active()),
                      key=lambda x: -x[0])
        if not bids or bids[0][0] < 10: return
        top, w = bids[0]
        second, sp = (bids[1] if len(bids) > 1 else (0, None))
        price = max(10, min(int(top), int(second) + 10))
        s.give_prop(w, i, price)
        s.ev(w, "wins auction for %s at $%d (list $%d)" % (B[i]["name"], price, B[i]["price"]))
        for q in s.active():
            if q.cfg.get("grudge") and q is not w and sp is q and second >= 10: q.ledger[w.id] -= 1

    # ------------------------------------------------------------ rent / landing
    def rent(s, i, dice, card=None):
        sqr, o = B[i], s.owner[i]
        if sqr["kind"] == "prop":
            h = s.houses[i]
            if h: return sqr["rents"][h]
            return sqr["rents"][0] * (2 if s.owns_all(o, sqr["group"]) else 1)
        n = sum(1 for j in GROUPS[sqr["group"]] if s.owner[j] == o)
        if sqr["kind"] == "rr": return 25 * 2 ** (n - 1) * (2 if card == "rr" else 1)
        return dice * (10 if (card == "util" or n == 2) else 4)

    def send_to_jail(s, p):
        p.pos, p.injail, p.jt = 10, True, 0
        s.ev(p, "goes to Jail")

    def move(s, p, steps):
        if p.pos + steps >= 40: p.cash += 200
        p.pos = (p.pos + steps) % 40

    def move_to(s, p, target):
        if target < p.pos: p.cash += 200
        p.pos = target

    def land(s, p, dice, card=None):
        sqr = B[p.pos]; k = sqr["kind"]
        if k == "gotojail": s.send_to_jail(p)
        elif k == "free":
            if s.rules["fp_bonus"]:
                p.cash += s.rules["fp_bonus"]
                s.ev(p, "lands on Free Parking, +$%d" % s.rules["fp_bonus"])
        elif k == "tax": s.pay(p, sqr["amt"], None)
        elif k == "cc": s.draw(p, "cc", dice)
        elif k == "chance": s.draw(p, "ch", dice)
        elif k in ("prop", "rr", "util"):
            o = s.owner[p.pos]
            if o is None:
                if s.should_buy(p, p.pos):
                    s.give_prop(p, p.pos, sqr["price"]); s.ev(p, "buys %s for $%d" % (sqr["name"], sqr["price"]))
                else:
                    s.auction(p.pos)
            elif o != p.id and not s.mort[p.pos]:
                own = s.players[o]
                if frozenset((p.id, o)) in s.pacts: return
                r = s.rent(p.pos, dice, card)
                if s.pay(p, r, own):
                    if r >= 250: s.ev(own, "collects $%d from %s on %s" % (r, p.name, sqr["name"]), 0)
                    if own.cfg.get("grudge"): own.ledger[p.id] += r / 100.0

    def draw(s, p, deck, dice):
        d = s.ch if deck == "ch" else s.cc
        c = d.pop(0)
        goojf = (deck == "ch" and c == 7) or (deck == "cc" and c == 4)
        if goojf: p.cards.append((deck, c))
        else: d.append(c)
        others = [o for o in s.active() if o is not p]
        if deck == "ch":
            if c == 0: s.move_to(p, 0)
            elif c == 1: s.move_to(p, 24); s.land(p, dice)
            elif c == 2: s.move_to(p, 11); s.land(p, dice)
            elif c == 3:
                s.move_to(p, 12 if p.pos < 12 or p.pos > 28 else 28); s.land(p, s.rng.randint(1, 6) + s.rng.randint(1, 6), "util")
            elif c in (4, 5):
                t = next(x for x in (5, 15, 25, 35) if x > p.pos) if p.pos < 35 else 5
                s.move_to(p, t); s.land(p, dice, "rr")
            elif c == 6: p.cash += 50
            elif c == 8: p.pos = (p.pos - 3) % 40; s.land(p, dice)
            elif c == 9: s.send_to_jail(p)
            elif c == 10:
                s.pay(p, sum(25 * h if h < 5 else 100 for h in (s.houses[i] for i in p.props)), None)
            elif c == 11: s.pay(p, 15, None)
            elif c == 12: s.move_to(p, 5); s.land(p, dice)
            elif c == 13: s.move_to(p, 39); s.land(p, dice)
            elif c == 14:
                for o in others:
                    if p.bankrupt: break
                    s.pay(p, 50, o)
            elif c == 15: p.cash += 150
        else:
            if c == 0: s.move_to(p, 0)
            elif c in (1, 9, 15): p.cash += {1: 200, 9: 100, 15: 100}[c]
            elif c in (2, 11): s.pay(p, 50, None)
            elif c in (3, 6): p.cash += {3: 50, 6: 100}[c]
            elif c == 5: s.send_to_jail(p)
            elif c == 7: p.cash += 20
            elif c == 8:
                for o in others:
                    pay = min(10, o.cash)
                    o.cash -= pay; p.cash += pay
            elif c == 10: s.pay(p, 100, None)
            elif c == 12: p.cash += 25
            elif c == 13:
                s.pay(p, sum(40 * h if h < 5 else 115 for h in (s.houses[i] for i in p.props)), None)
            elif c == 14: p.cash += 10

    # ------------------------------------------------------------ jail
    def danger(s, p):
        return sum(1 for o in s.active() if o is not p for g in COLOR
                   if s.owns_all(o.id, g) and sum(s.houses[i] for i in GROUPS[g]) >= 2 * len(GROUPS[g]) - 1)

    def jail_choice(s, p):
        unowned = sum(1 for i in range(40) if B[i]["group"] and s.owner[i] is None)
        d = s.danger(p); fl = s.floor(p)
        if p.cfg["jail"] == "strategic":
            if unowned <= 6 and d >= 1: return "roll"
            if p.cards: return "card"
            return "pay" if p.cash - 50 >= fl * .4 else "roll"
        if d >= 3: return "roll"
        if p.cards and unowned > 3: return "card"
        return "pay" if p.cash - 50 >= fl * .5 else "roll"

    # ------------------------------------------------------------ building / management
    def build_floor(s, p): return max(50, int(s.floor(p) * s.cv(p, "build_mult")))

    def manage(s, p):
        fl = s.floor(p)
        for i in sorted((i for i in p.props if s.mort[i]), key=lambda i: -B[i]["price"]):
            cost = int(B[i]["price"] / 2 * 1.1)
            if p.cash - cost >= fl + (0 if p.cfg.get("leverage") else 100):
                p.cash -= cost; s.mort[i] = False
        s.build_phase(p)

    def build_phase(s, p):
        cfg = p.cfg
        late = p.turns >= 20
        while True:
            best = None
            for g in COLOR:
                if not s.owns_all(p.id, g) or any(s.mort[i] for i in GROUPS[g]): continue
                mn = min(s.houses[i] for i in GROUPS[g])
                for i in GROUPS[g]:
                    h = s.houses[i]
                    if h != mn or h >= cfg["max_house"]: continue
                    if h == 4 and s.hotels_left <= 0: continue
                    if h < 4 and s.houses_left <= 0: continue
                    roi = (B[i]["rents"][h + 1] - B[i]["rents"][h]) / B[i]["hc"]
                    if best is None or roi > best[0]: best = (roi, i)
            if not best: break
            i = best[1]; cost = B[i]["hc"]
            bf = s.build_floor(p)
            if cfg.get("endgame"):
                bf = 100 if late else 450
            if p.cash - cost < bf:
                if (cfg.get("leverage") or (cfg.get("endgame") and late)) and s.mortgage_for(p, cost + bf):
                    pass
                else:
                    break
            p.cash -= cost
            if s.houses[i] == 4:
                s.houses[i] = 5; s.hotels_left -= 1; s.houses_left += 4
            else:
                s.houses[i] += 1; s.houses_left -= 1
            if s.houses[i] in (3, 5) or s.rng.random() < .15:
                s.ev(p, "builds %s on %s" % ("a HOTEL" if s.houses[i] == 5 else "house #%d" % s.houses[i], B[i]["name"]))

    # ------------------------------------------------------------ trading
    def V(s, p, S):
        tot, fav = 0, s.fav(p)
        for g, idxs in GROUPS.items():
            own = [i for i in idxs if i in S]
            if not own: continue
            k, n = len(own), len(idxs)
            base = sum(B[i]["price"] for i in own) * (1.25 if g in fav else 1.0)
            if g in COLOR:
                if k == n: base += MONO * W[g] * SUMP[g] * p.cfg["complete_mult"]
                elif k == n - 1: base += .12 * W[g] * SUMP[g]
            elif g == "railroad": base *= 1 + .2 * (k - 1)
            else: base *= 1 + .15 * (k - 1)
            tot += base
        return tot

    def delta(s, p, opp, give, get, cash_in):
        before = set(p.props); after = (before - set(give)) | set(get)
        d = s.V(p, after) - s.V(p, before) + cash_in
        ob = set(opp.props); oa = (ob - set(get)) | set(give)
        L = s.leader()
        for g in COLOR:
            if all(i in oa for i in GROUPS[g]) and not all(i in ob for i in GROUPS[g]):
                m = p.cfg["deny"] * MONO * W[g] * SUMP[g]
                if p.cfg.get("kingmaker") and opp is L: m *= 2.5
                d -= m
        return d

    def margin(s, p, opp, give, get, proposer=None):
        size = sum(B[i]["price"] for i in list(give) + list(get))
        m = p.cfg["tm"] * size
        if p.cfg.get("broker") and p.turns < 25: m = -.12 * size
        if p.cfg.get("grudge"):
            led = p.ledger[opp.id]
            if led < -1.5: m = max(m, .3 * size)
            elif led > 1: m = min(m, 0)
        if p.cfg.get("kingmaker") and opp is s.leader(): m = max(m, .25 * size)
        if proposer is not None: m -= proposer.cfg.get("persuade", 0) * size
        return m

    def best_swap(s, p, o, g):
        best, bv = None, 0
        for i in p.props:
            gi = B[i]["group"]
            if gi == g or s.mort[i] or s.group_built(gi): continue
            n = len(GROUPS[gi])
            if sum(1 for j in GROUPS[gi] if s.owner[j] == p.id) >= n - 1 and gi in COLOR: continue
            gain = s.V(o, o.props | {i}) - s.V(o, o.props)
            loss = s.V(p, p.props) - s.V(p, p.props - {i})
            if gain - loss > bv: best, bv = i, gain - loss
        return best

    def price(s, p, o, give, get):
        dp0 = s.delta(p, o, give, get, 0)
        dt0 = s.delta(o, p, get, give, 0)
        S = dp0 + dt0
        mp = s.margin(p, o, give, get)
        mt = s.margin(o, p, get, give, proposer=p)
        lo, hi = mt - dt0, dp0 - mp
        if lo > hi: return None
        x = max(mt, p.cfg["share"] * S) - dt0
        x = min(max(x, lo), hi)
        ctf = 50 if p.cfg.get("leverage") else min(s.floor(p), 200) * .5
        if x > p.cash - ctf:
            if lo <= p.cash - ctf: x = p.cash - ctf
            else: return None
        if x < 0 and -x > o.cash - 50: return None
        if x > 1.5 * sum(B[i]["price"] for i in get) + 100: return None
        return dict(p=p, o=o, give=list(give), get=list(get), x=int(x), dp=dp0 - x)

    def try_trades(s, p):
        cfg = p.cfg
        if s.rnd < 3: return
        if cfg.get("vulture"): s.bailout(p)
        if s.rng.random() > cfg["trade_prop"]: return
        L = s.leader(); cands = []
        for g in COLOR:
            idxs = GROUPS[g]
            if not any(s.owner[i] == p.id for i in idxs): continue
            missing = [i for i in idxs if s.owner[i] != p.id]
            if not missing: continue
            owners = {s.owner[i] for i in missing}
            if len(owners) != 1 or None in owners: continue
            o = s.players[owners.pop()]
            if o.bankrupt or any(s.mort[i] or s.houses[i] for i in idxs): continue
            if s.cool.get((p.id, o.id, g), 0) > s.rnd: continue
            if (cfg.get("kingmaker") or cfg.get("diplomat")) and L is o: continue
            for var in ("cash", "swap"):
                give = []
                if var == "swap":
                    q = s.best_swap(p, o, g)
                    if q is None: continue
                    give = [q]
                d = s.price(p, o, give, missing)
                if d: cands.append((d["dp"], g, d))
        if not cands: return
        cands.sort(key=lambda c: -c[0])
        _, g, d = cands[0]
        s.propose(d, g)

    def propose(s, d, g):
        p, o = d["p"], d["o"]
        size = sum(B[i]["price"] for i in d["give"] + d["get"])
        real = s.delta(o, p, d["get"], d["give"], d["x"]) + s.rng.gauss(0, o.cfg["noise"] * size)
        mt = s.margin(o, p, d["get"], d["give"], proposer=p)
        if o.cfg.get("contrarian") and o is not s.leader() and p is s.leader(): mt -= .2 * size
        if real >= mt:
            for i in d["give"]: s.owner[i] = o.id; p.props.discard(i); o.props.add(i)
            for i in d["get"]: s.owner[i] = p.id; o.props.discard(i); p.props.add(i)
            p.cash -= d["x"]; o.cash += d["x"]
            s.cool[(p.id, o.id, g)] = s.rnd + 3
            s.ev(p, "TRADE with %s: gets %s%s%s" % (
                o.name, "+".join(B[i]["name"] for i in d["get"]),
                (" for " + "+".join(B[i]["name"] for i in d["give"])) if d["give"] else "",
                " plus $%d" % d["x"] if d["x"] > 0 else (" and receives $%d" % -d["x"] if d["x"] < 0 else "")), 0)
            if o.cfg.get("grudge"): o.ledger[p.id] += 1
            if p.cfg.get("grudge"): p.ledger[o.id] += 1
        else:
            s.cool[(p.id, o.id, g)] = s.rnd + 10
            if p.cfg.get("grudge"): p.ledger[o.id] -= 1

    def bailout(s, p):
        for o in s.active():
            if o is p or o.cash >= 150 or p.cash < s.floor(p) * .6 + 100: continue
            c = [i for i in o.props if not s.mort[i] and not s.group_built(B[i]["group"])]
            if not c: continue
            i = max(c, key=lambda j: B[j]["price"])
            offer = int(.55 * B[i]["price"])
            if p.cash - offer < s.floor(p) * .6: continue
            s.owner[i] = p.id; o.props.discard(i); p.props.add(i)
            p.cash -= offer; o.cash += offer
            s.ev(p, "BAILOUT: buys %s from distressed %s for $%d (list $%d)" % (B[i]["name"], o.name, offer, B[i]["price"]), 0)
            return

    # ------------------------------------------------------------ per-turn meta behaviours
    def start_actions(s, p):
        cfg = p.cfg
        if cfg.get("momentum") and len(p.nwh) >= 6:
            ch = p.nwh[-1] - p.nwh[-6]
            p.mood = "hot" if ch > 150 else ("tilt" if ch < -150 else "steady")
        if cfg.get("chameleon") and p.turns >= 10 and p.turns % 10 == 0:
            others = [o for o in s.active() if o is not p]
            if others:
                L = max(others, key=s.nw)
                p.floor_adj = 50 if L.cfg["floor"] <= 175 else -50
                p.style = dict(build_mult=L.cfg["build_mult"], auc_mult=L.cfg["auc_mult"])
                avoid = s.fav(L)
                p.fav_override = set(sorted((g for g in COLOR if g not in avoid), key=lambda g: -W[g])[:3])
        if cfg.get("completionist"):
            sc = []
            for g in cfg["fav"]:
                if g not in COLOR: continue
                mine = sum(1 for i in GROUPS[g] if s.owner[i] == p.id)
                blocked = any(s.owner[i] not in (None, p.id) for i in GROUPS[g])
                sc.append((mine / len(GROUPS[g]) - (.3 if blocked else 0), g))
            p.targets = [g for _, g in sorted(sc, reverse=True)[:2]]
        if cfg.get("diplomat"):
            for pact in list(s.pacts):
                if p.id in pact:
                    q = s.players[next(iter(pact - {p.id}))]
                    if q.bankrupt or s.nw(q) > 1.3 * s.nw(p) or p.cash < 200:
                        s.pacts.discard(pact); s.ev(p, "breaks rent pact with %s" % q.name)
            if not any(p.id in x for x in s.pacts) and p.turns >= 10:
                L = s.leader()
                c = [o for o in s.active() if o is not p and o is not L]
                if c and s.rng.random() < .5:
                    q = s.rng.choice(c); s.pacts.add(frozenset((p.id, q.id)))
                    s.ev(p, "signs RENT-IMMUNITY PACT with %s" % q.name, 0)
        s.manage(p)
        s.try_trades(p)
        s.manage(p)

    # ------------------------------------------------------------ turn / game
    def play_turn(s, p):
        p.turns += 1
        p.nwh.append(s.nw(p))
        s.start_actions(p)
        if p.bankrupt: return
        dcount = 0
        while True:
            if p.injail:
                act = s.jail_choice(p)
                if act == "card":
                    deck, c = p.cards.pop()
                    (s.ch if deck == "ch" else s.cc).append(c)
                    p.injail, p.jt = False, 0
                elif act == "pay":
                    if not s.pay(p, 50, None): return
                    p.injail, p.jt = False, 0
            d1, d2 = s.rng.randint(1, 6), s.rng.randint(1, 6)
            dbl, tot = d1 == d2, d1 + d2
            if p.injail:
                if dbl:
                    p.injail, p.jt = False, 0
                    s.move(p, tot); s.land(p, tot)
                else:
                    p.jt += 1
                    if p.jt >= 3:
                        if not s.pay(p, 50, None): return
                        p.injail, p.jt = False, 0
                        s.move(p, tot); s.land(p, tot)
                break
            if dbl:
                dcount += 1
                if dcount == 3:
                    s.send_to_jail(p); break
            s.move(p, tot); s.land(p, tot)
            if p.bankrupt: return
            if p.injail or not dbl: break
        if not p.bankrupt: s.manage(p)

    def run(s, max_rounds=300):
        names = ", ".join(p.name for p in s.players)
        s.ev(s.players[0], "--- game start: %s ---" % names)
        for s.rnd in range(1, max_rounds + 1):
            for p in s.players:
                if p.bankrupt: continue
                if len(s.active()) == 1: break
                s.play_turn(p)
            if len(s.active()) == 1: break
        act = s.active()
        stalled = len(act) > 1
        winner = max(act, key=s.nw)
        return winner, stalled


# ----------------------------------------------------------------- runners
def narrated(seed, names, CFG):
    g = Game(names, CFG, random.Random(seed), verbose=True)
    w, stalled = g.run()
    out = g.logs + ["", "=== RESULT: %s wins%s after %d rounds ===" % (w.name, " on net worth (round cap)" if stalled else "", g.rnd)]
    placing = [p.name for p in reversed(g.order)]
    out.append("Bankruptcy order (first out -> last): " + ", ".join(p.name for p in g.order))
    return "\n".join(out), w.name, stalled


def tourney(n, size, seed, CFG):
    rng = random.Random(seed)
    names = list(CFG)
    st = {n_: dict(g=0, w=0, stall_w=0, place=0.0, surv=0) for n_ in names}
    for _ in range(n):
        table = rng.sample(names, size)
        g = Game(table, CFG, random.Random(rng.random()))
        w, stalled = g.run()
        alive = sorted([p for p in g.active() if p is not w], key=g.nw, reverse=True)
        ranking = [w] + alive + list(reversed(g.order))
        for pl in g.players:
            r = st[pl.name]; r["g"] += 1
            r["place"] += ranking.index(pl) + 1
            r["surv"] += 0 if pl.bankrupt else 1
        st[w.name]["w"] += 1
        if stalled: st[w.name]["stall_w"] += 1
    return st


if __name__ == "__main__":
    CFG = load_cfg()
    mode = sys.argv[1]
    if mode == "game":
        txt, w, st = narrated(int(sys.argv[2]), sys.argv[3:], CFG)
        print(txt)
    else:
        n = int(sys.argv[2]); size = int(sys.argv[3]) if len(sys.argv) > 3 else 4
        seed = int(sys.argv[4]) if len(sys.argv) > 4 else 1
        res = tourney(n, size, seed, CFG)
        json.dump(res, open("tourney_results.json", "w"), indent=1)
        for k, v in sorted(res.items(), key=lambda kv: -kv[1]["w"] / max(1, kv[1]["g"])):
            print("%-28s wins %5.1f%%  avg place %.2f  (%d games)" % (k, 100 * v["w"] / v["g"], v["place"] / v["g"], v["g"]))