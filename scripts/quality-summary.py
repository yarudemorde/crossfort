"""Python 3.10+, no third-party dependencies. Run after the three self-play jobs."""
from collections import Counter, defaultdict
import json, math, pathlib, statistics, sys
D = pathlib.Path(sys.argv[1] if len(sys.argv)>1 else "network-test-results/quality")
def read(name):
    return json.loads((D/(name+'.json')).read_text(encoding='utf-8'))
def pct(w,n):
    return round(100*w/n,3) if n else None
def summarize(games):
    n=len(games)
    done=[g for g in games if g['winner']]
    w=sum(g['firstWon'] for g in done)
    m=len(done)
    z=1.96
    a=w/m+z*z/(2*m)
    b=z*math.sqrt((w/m)*(1-w/m)/m+z*z/(4*m*m))
    ci=[round(100*(a+x*b)/(1+z*z/m),2) for x in [-1,1]]
    return dict(games=n,decided=m,first=w,firstPct=pct(w,m),wilson=ci,
                used=sum(bool(g['reserveUsedTurn']) for g in games),
                median=statistics.median(g['round'] for g in done),
                p90=sorted(g['round'] for g in done)[math.ceil(.9*m)-1])
def paired(left,right):
    t=Counter()
    for a,b in zip(left,right,strict=True):
        assert (a['index'],a['seed'],a['a'],a['b'])==(b['index'],b['seed'],b['a'],b['b'])
        if not a['winner'] or not b['winner']: t['missing']+=1
        else:t[''.join('F' if x['firstWon'] else 'S' for x in (a,b))]+=1
    return t
def seats(games):
    for game in games:
        for seat,other in [('player','enemy'),('enemy','player')]:
            yield game,game[seat],game[other],seat==game['first'],(game['winner']==seat if game['winner'] else None)
def deck(rows):
    rows=list(rows)
    done=[r for r in rows if r[-1]!=None]
    f=[r for r in done if r[-2]]
    s=[r for r in done if not r[-2]]
    total=Counter()
    for _,seat,*_ in rows:
        total.update({k:v for k,v in seat.items() if isinstance(v,(int,float))})
    def tally(r):
        w=sum(x[-1] for x in r)
        return [w,len(r),pct(w,len(r))]
    return dict(all=tally(done),first=tally(f),second=tally(s),seats=len(rows),
        pass3=sum(a.get('firstPlay',999)>3 for g,a,*_ in rows),
        metrics=total,front=pct(total['reply'],total['mixed']),uniform=pct(total['expected'],total['mixed']))
def card_results(data,games,pool):
    # Opening-hand association, stratified by own and opposing recipe and initiative.
    # Calculate differences within strata, weighted by both groups' sample sizes.
    # Draws are not independent treatment assignments. Do not infer causality.
    strata=defaultdict(list)
    for g,x,y,f,w in seats(games):
        if w is not None:strata[x['id'],y['id'],f].append((x['opening'],w))
    totals=defaultdict(Counter)
    for key,entries in data['stats'][pool].items():
        for c,vals in entries.items():totals[c].update(vals)
    for (a,b,f),observations in strata.items():
        for card in set(c for hand,_ in observations for c in hand):
            field=totals[card]
            yes=[w for hand,w in observations if card in hand]
            no=[w for hand,w in observations if card not in hand]
            field['open']+=len(yes)
            field['openWins']+=sum(yes)
            if not no:continue
            k=len(yes)*len(no)/len(observations)
            field['weight']+=k
            field['difference']+=k*(statistics.mean(yes)-statistics.mean(no))
    for card,vals in totals.items():
        weight=vals.pop('weight',0)
        vals['delta']=pct(vals.pop('difference',0),weight)
    return totals
def main():
    base=read('replay')['games']
    control=[x for x in base if not x['enabled']]
    live=[x for x in base if x['enabled']]
    order=read('order')
    verify=[x['normal'] for x in order]
    flip=[x['flipped'] for x in order]
    assert live==verify
    result={'control':summarize(control),'enabled':summarize(live),'flipped':summarize(flip),
            'reservePair':paired(control,live),'orderPair':paired(live,flip)}
    data=read('audit')
    for pool,defs in data['pools'].items():
        games=[x for x in data['games'] if x['pool']==pool]
        assert len(games)==(6480 if pool=='field' else 1440)
        rows=list(seats(games))
        allstats=deck(rows)
        detail={}
        for d in defs:
            selected=[r for r in rows if r[1]['id']==d['id']]
            assert len(selected)==sum(r[-2] for r in selected)*2
            detail[d['id']]=dict(name=d['name'],**deck(selected),matchups={
              o['id']:deck(r for r in selected if r[2]['id']==o['id'])['all'] for o in defs})
        result[pool]=dict(summary=summarize(games),total=allstats,
          decks=detail,cards=card_results(data,games,pool))
    if (D/'explore.json').exists():
        rows=read('explore')['rows']
        result['explore']=[]
        variants=[[r for r in rows if r['v']==v] for v in range(4)]
        for group in variants:
            done=[r for r in group if r['winner']]
            counter=Counter()
            for r in group:counter.update(r['discovered'])
            pairs=[(r['win'],t['win']) for r,t in zip(variants[0],group,strict=True) if r['winner'] and t['winner']]
            result['explore'].append(dict(resolved=len(done),wins=sum(r['win'] for r in done),
                pct=pct(sum(r['win'] for r in done),len(done)),discoveries=counter,
                gained=pairs.count((False,True)),lost=pairs.count((True,False))))
    (D/'summary.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    for key,v in result.items():print(key,v.get('summary',v) if isinstance(v,dict) else v)
if __name__=='__main__':main()
