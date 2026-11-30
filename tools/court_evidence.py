"""Evidence-based Court v1.2. Standard library only."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from datetime import datetime, timezone

VERSION="1.2"
SCOPES=("research","adult_pilot","public_release")
VOTES=("SUPPORT","REVISE","INSUFFICIENT")
RUBRIC={"social_value":15,"market_need":20,"competition":15,"product":15,"safety_privacy":15,"sustainability":15,"team":5}
STATUS={"documented","reported","planned","missing","external"}
NOTICE="AI simulation; not independent human evidence, clinical clearance or investment advice."
VOTE_TASK="""Return only JSON: votes (object with research, adult_pilot, public_release, each SUPPORT, REVISE or INSUFFICIENT), reason (concise string), evidence_ids (array of supplied IDs or []). Research means internal R&D; adult_pilot means controlled consenting adult testing after safety/privacy review; public_release means public commercial service. Missing evidence is not proof a task was never done. Separate documented facts, reports, plans and gaps. Do not block ordinary stakeholder interviews solely because minor approval is missing. Never authorize minor access."""
JUDGE_TASK="""Return only JSON: scores (exact rubric keys, integers 0 to respective maxima), summary (string separating three scopes), blockers (nonempty array of scope-specific strings), actions (nonempty array of strings with priority, suggested owner, deliverable and acceptance test), evidence_ids (array of exact supplied IDs or []). Score maturity, not promise. Respect fixed tallies; do not claim clinical/regulatory approval or fabricate evidence. Distinguish documented, reported, planned and missing materials. Traditional Chinese, concise."""

def canonical(v):
    return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(",",":"))

def digest(v):
    return hashlib.sha256(canonical(v).encode()).hexdigest()

def read_pack(paths):
    entries=[]
    for path in paths:
        data=json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(data,list): raise ValueError("Expected evidence array")
        entries.extend(data)
    ids=set()
    for e in entries:
        if not isinstance(e,dict) or set(e)!={"id","status","source","content"}: raise ValueError("Invalid record")
        if not all(isinstance(v,str) and v.strip() for v in e.values()): raise ValueError("Empty field")
        if not re.fullmatch(r"E[0-9]{3,5}",e["id"]) or e["id"] in ids or e["status"] not in STATUS: raise ValueError("Invalid or duplicate ID/status")
        ids.add(e["id"])
    if len(entries)>50 or len(canonical(entries))>24000: raise ValueError("Evidence too large")
    return entries

def obj(raw):
    s=raw.strip()
    fence=chr(96)*3
    if s.startswith(fence) and s.endswith(fence):
        s=s.split("\n",1)[1].rsplit(fence,1)[0].strip()
    d=json.loads(s)
    if not isinstance(d,dict): raise ValueError("Expected object")
    return d

def refs(d,ids):
    r=d.get("evidence_ids")
    if not isinstance(r,list) or any(not isinstance(x,str) or x not in ids for x in r): raise ValueError("Unknown reference")
    return list(dict.fromkeys(r))

def nonempty(s):
    return isinstance(s,str) and bool(s.strip())

def vote(raw,ids):
    d=obj(raw); v=d.get("votes")
    if not isinstance(v,dict) or set(v)!=set(SCOPES) or any(x not in VOTES for x in v.values()) or not nonempty(d.get("reason")): raise ValueError("Invalid vote")
    return {"votes":v,"reason":d["reason"],"evidence_ids":refs(d,ids)}

def judge(raw,ids):
    d=obj(raw); s=d.get("scores")
    if not isinstance(s,dict) or set(s)!=set(RUBRIC) or any(type(v) is not int or not 0<=v<=RUBRIC[k] for k,v in s.items()): raise ValueError("Invalid scores")
    if not nonempty(d.get("summary")): raise ValueError("Missing summary")
    for k in ("blockers","actions"):
        if not isinstance(d.get(k),list) or not d[k] or not all(nonempty(x) for x in d[k]): raise ValueError("Invalid actions/blockers")
    return {"scores":s,"total":sum(s.values()),"summary":d["summary"],"blockers":d["blockers"],"actions":d["actions"],"evidence_ids":refs(d,ids)}

def write(path,text):
    fd,name=tempfile.mkstemp(prefix=".court-",dir=path.parent)
    try:
        with os.fdopen(fd,"w",encoding="utf-8") as f:
            f.write(text); f.flush(); os.fsync(f.fileno())
        os.replace(name,path)
    finally:
        if os.path.exists(name): os.unlink(name)

def save(path,d):
    write(path,json.dumps(d,ensure_ascii=False,indent=2)+"\n")

def tally(rows):
    return {s:{v:sum(r["votes"][s]==v for r in rows) for v in VOTES} for s in SCOPES}

def review(case,ev,roles,model,call,folder,resume=False):
    ids={e["id"] for e in ev}
    base={"case":case,"evidence":ev,"scopes":SCOPES}
    identity=digest({"version":VERSION,"model":model,"roles":list(roles),"input":base,"rubric":RUBRIC})
    cp=folder/"checkpoint.json"
    if resume:
        state=json.loads(cp.read_text(encoding="utf-8"))
        if state.get("identity")!=identity or not isinstance(state.get("stages"),dict): raise ValueError("Checkpoint identity mismatch")
    else:
        if cp.exists(): raise ValueError("Checkpoint exists")
        state={"identity":identity,"stages":{}}
        save(cp,state)
    stages=state["stages"]; new=0
    def stage(key,role,task,payload,validate):
        nonlocal new
        print(("Reuse: " if key in stages else "Run: ")+key,file=sys.stderr,flush=True)
        try:
            if key in stages: return validate(stages[key])
            raw=call(role,task,payload)
            result=validate(raw)
            new+=1; stages[key]=raw; save(cp,state)
            return result
        except Exception as exc:
            raise RuntimeError("Stage failed: "+key+" ("+type(exc).__name__+")") from None
    def prose(raw):
        if not nonempty(raw): raise ValueError("Empty argument")
        return raw
    def v(raw): return vote(raw,ids)
    first=[dict(role=r,**stage("initial-"+str(i+1),r,VOTE_TASK,base,v)) for i,r in enumerate(roles)]
    p=stage("prosecution","Prosecutor","Strongest evidence-based objections. Cite supplied IDs. Separate three scopes.",base,prose)
    d=stage("defense","Defense","Strongest honest defense. Cite supplied IDs. Separate three scopes.",base,prose)
    opening=dict(base,prosecution=p,defense=d)
    pr=stage("prosecution-rebuttal","Prosecutor","Respond to defense; concede strengths. Never invent evidence.",opening,prose)
    dr=stage("defense-rebuttal","Defense","Respond to prosecution; concede weaknesses. Never invent evidence.",opening,prose)
    debate=dict(opening,prosecution_rebuttal=pr,defense_rebuttal=dr)
    last=[dict(role=r,**stage("final-"+str(i+1),r,VOTE_TASK+" Explain why your initial position changed or stayed.",dict(debate,own_initial=first[i]),v)) for i,r in enumerate(roles)]
    a,b=tally(first),tally(last)
    j=stage("judge","Judge",JUDGE_TASK,dict(debate,rubric=RUBRIC,initial_votes=first,final_votes=last,initial_counts=a,final_counts=b),lambda raw:judge(raw,ids))
    return {"version":VERSION,"disclaimer":NOTICE,"model":model,"input_digest":identity,"created_utc":datetime.now(timezone.utc).isoformat(),"jurors":len(roles),"model_calls":2*len(roles)+5,"new_successful_calls":new,"rubric":RUBRIC,"initial_votes":first,"final_votes":last,"initial_counts":a,"final_counts":b,"record":debate,"judge":j,"release_authorized":False}

def compare(r,old):
    if any(old.get(k)!=r[k] for k in ("version","rubric","jurors","model")): raise ValueError("Incompatible history")
    s=old["judge"]["scores"]
    if set(s)!=set(RUBRIC) or any(type(v) is not int or not 0<=v<=RUBRIC[k] for k,v in s.items()): raise ValueError("Invalid history scores")
    return {"previous_input_digest":old.get("input_digest"),"previous_created_utc":old.get("created_utc"),"score_delta":{k:r["judge"]["scores"][k]-s[k] for k in RUBRIC},"total_delta":r["judge"]["total"]-sum(s.values()),"warning":"AI maturity estimates, not causal evidence."}

def markdown(r):
    j=r["judge"]
    lines=["# MiraclePaw Court "+VERSION,"",NOTICE,"","Model: "+r["model"],"Stages: "+str(r["model_calls"]),"","## Votes (support/revise/insufficient)","|Scope|Initial|Final|","|---|---|---|"]
    for s in SCOPES:
        def fmt(c): return "/".join(str(c[s][v]) for v in VOTES)
        lines.append("|"+s+"|"+fmt(r["initial_counts"])+"|"+fmt(r["final_counts"])+"|")
    lines+=["","## Maturity: "+str(j["total"])+"/100"]+["- "+k+": "+str(j["scores"][k])+"/"+str(v) for k,v in RUBRIC.items()]
    lines+=["","## Decision",j["summary"],"","## Blockers"]+["- "+x for x in j["blockers"]]
    lines+=["","## Actions"]+["- "+x for x in j["actions"]]+["","Evidence: "+", ".join(j["evidence_ids"])]
    for a,b in zip(r["initial_votes"],r["final_votes"]): lines+=["","### "+a["role"],"Initial: "+canonical(a),"Final: "+canonical(b)]
    if "comparison" in r: lines+=["","## Comparison",canonical(r["comparison"])]
    return "\n".join(lines+["","No public release is authorized. Full debate and evidence: verdict.json.",""])

def self_test(roles,quick):
    def mock(role,task,payload):
        if role=="Judge": return canonical({"scores":RUBRIC,"summary":"mock","blockers":["mock"],"actions":["mock"],"evidence_ids":["E001"]})
        if role in roles:
            if "own_initial" not in payload: assert "prosecution" not in payload
            assert "initial_votes" not in payload and "final_votes" not in payload
            return canonical({"votes":dict.fromkeys(SCOPES,"REVISE"),"reason":"mock","evidence_ids":["E001"]})
        return "mock"
    ev=[{"id":"E001","status":"reported","source":"synthetic","content":"synthetic"}]
    with tempfile.TemporaryDirectory() as tmp:
        root=Path(tmp)
        for i,rr in enumerate((roles,quick)):
            folder=root/str(i); folder.mkdir(); seen=[]
            def interrupted(*args):
                seen.append(args[0])
                if len(seen)==3: raise TimeoutError()
                return mock(*args)
            try: review("case",ev,rr,"mock",interrupted,folder)
            except RuntimeError: pass
            else: raise AssertionError("Interruption not caught")
            r=review("case",ev,rr,"mock",mock,folder,True)
            assert r["model_calls"]==2*len(rr)+5 and r["new_successful_calls"]==r["model_calls"]-2
            assert r["judge"]["total"]==100 and r["final_counts"]["research"]["REVISE"]==len(rr)
            assert compare(r,r)["total_delta"]==0 and "100/100" in markdown(r)
            assert review("case",ev,rr,"mock",mock,folder,True)["new_successful_calls"]==0
            try: review("changed",ev,rr,"mock",mock,folder,True)
            except ValueError: pass
            else: raise AssertionError("Changed input accepted")
        bad=canonical({"votes":dict.fromkeys(SCOPES,"SUPPORT"),"reason":"mock","evidence_ids":["E999"]})
        try: vote(bad,{"E001"})
        except ValueError: pass
        else: raise AssertionError("Unknown reference accepted")
        invalid=canonical({"scores":dict(RUBRIC,social_value=16),"summary":"mock","blockers":["mock"],"actions":["mock"],"evidence_ids":[]})
        try: judge(invalid,set())
        except ValueError: pass
        else: raise AssertionError("Invalid scores accepted")
        p=root/"pack.json"; save(p,ev+ev)
        try: read_pack([p])
        except ValueError: pass
        else: raise AssertionError("Duplicate IDs accepted")
    print("v1.2 mock tests passed: full/quick, isolation, resume, identity, validation, reports, comparison. No real API calls.")

def cli(call,roles,quick):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--case",type=Path)
    p.add_argument("--evidence",type=Path,action="append",default=[])
    p.add_argument("--quick",action="store_true")
    p.add_argument("--send",action="store_true",help="Authorize sending sanitized non-sensitive inputs to DeepSeek")
    p.add_argument("--resume",type=Path,help="Private run directory printed by previous run")
    p.add_argument("--compare",type=Path,help="Previous v1.2 verdict.json")
    p.add_argument("--self-test",action="store_true")
    a=p.parse_args()
    if a.self_test: self_test(roles,quick); return
    if not a.case or not a.send: p.error("--case and --send required; no personal or confidential data")
    model=os.getenv("DEEPSEEK_MODEL")
    if not os.getenv("DEEPSEEK_API_KEY") or not model: p.error("Set DEEPSEEK_API_KEY and DEEPSEEK_MODEL")
    try:
        case=a.case.read_text(encoding="utf-8").strip()
        if not case or len(case)>20000: raise ValueError("Invalid case length")
        ev=read_pack(a.evidence)
        root=Path.home()/"MiraclePaw-Court-Reports"
        if a.resume:
            folder=a.resume.expanduser().resolve()
            if not (folder/"checkpoint.json").is_file(): raise ValueError("Missing checkpoint")
        else:
            root.mkdir(mode=0o700,exist_ok=True)
            folder=Path(tempfile.mkdtemp(prefix="run-",dir=root))
        print("Run directory: "+str(folder),file=sys.stderr,flush=True)
        r=review(case,ev,quick if a.quick else roles,model,call,folder,bool(a.resume))
        if a.compare: r["comparison"]=compare(r,json.loads(a.compare.read_text(encoding="utf-8")))
        save(folder/"verdict.json",r); write(folder/"verdict.md",markdown(r))
        print("Reports saved: "+str(folder),file=sys.stderr,flush=True)
        print(json.dumps(r,ensure_ascii=False,indent=2))
    except Exception as exc:
        if type(exc) is RuntimeError and str(exc).startswith("Stage failed: "): print(str(exc),file=sys.stderr)
        print("Court failed ("+type(exc).__name__+"); use --resume with identical inputs if checkpoint exists.",file=sys.stderr)
        sys.exit(1)
