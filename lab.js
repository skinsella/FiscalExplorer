"use strict";
const $ = id => document.getElementById(id);
const {rows, transitions, parliament, irelandFiscal, irelandGNIStar} = JSON.parse($("dataset").textContent);
// Irish ratios can be shown against GNI*. Everything else, including every model, stays on GDP.
const gniFactor=new Map(irelandGNIStar.map(r=>[r.year,r.gdp_eur_m/r.gni_star_eur_m]));
let irishBase="gni";
const baseLabel=code=>code==="IRL" && irishBase==="gni"?"GNI*":"GDP";
const toBase=(code,year,v)=>{
  if(code!=="IRL" || irishBase==="gdp" || !Number.isFinite(v)) return v;
  const factor=gniFactor.get(year);
  return factor?v*factor:null;
};
const years = rows.map(r => r.year);
const first = Math.min(...years), last = Math.max(...years);
const codes = [...new Set(rows.map(r => r.iso3c))].sort();
const countryNames = Object.fromEntries("AUS:Australia AUT:Austria BEL:Belgium CAN:Canada CHE:Switzerland CHL:Chile CZE:Czechia DEU:Germany DNK:Denmark ESP:Spain EST:Estonia FIN:Finland FRA:France GBR:United_Kingdom GRC:Greece HUN:Hungary IRL:Ireland ISL:Iceland ISR:Israel ITA:Italy JPN:Japan KOR:South_Korea LTU:Lithuania LUX:Luxembourg LVA:Latvia MEX:Mexico NLD:Netherlands NOR:Norway NZL:New_Zealand POL:Poland PRT:Portugal SVK:Slovakia SVN:Slovenia SWE:Sweden TUR:Türkiye USA:United_States".split(" ").map(pair => pair.replaceAll("_", " ").split(":")));
const name = code => countryNames[code] || code;
const outcomes = {
  next_surplus:"Next-year surplus", ndi_kw:"Keyword discourse index",
  nfi_llm:"LLM IMF surveillance language index", nci_llm:"LLM compliance index",
  onset:"Surplus entry", continue:"First-year continuation", collapse:"Established-surplus collapse",
  redistribute:"Redistribute versus save", fiscal_balance:"Fiscal balance (% GDP)",
  ndi_llm:"LLM discourse index", change_debt_pct_gdp:"Next-year debt ratio change",
  change_revenue_pct_gdp:"Next-year revenue ratio change",
  change_expenditure_pct_gdp:"Next-year expenditure ratio change"
};
const predictors = {
  lag_ndi:"Prior-year LLM discourse index", lag_ndi_kw:"Prior-year keyword discourse index",
  lag_nfi_llm:"Prior-year LLM IMF surveillance language index", lag_nci_llm:"Prior-year LLM compliance index",
  lag_norm_bridge_kw:"Prior-year keyword composite norms measure",
  lag_norm_bridge_llm:"Prior-year LLM composite norms measure",
  lag_debt:"Prior-year debt ratio (pp of GDP)", lagged_slack:"Prior-year output gap below −2 pp",
   L1_fri:"Prior-year fiscal rule index",
  L1_fc:"Prior-year fiscal council indicator", L1_gdp:"Prior-year GDP growth (pp)",
  L1_gap:"Prior-year output gap (pp)", structural_fb:"Structural fiscal balance (pp of GDP)",
  fiscal_balance:"Fiscal balance (pp of GDP)", prior_surplus:"Prior surplus years in panel",
  ldur:"Log(1 + established-surplus duration)", L1_elec:"Prior-year election indicator",
  L1_frag:"Prior-year party fragmentation", L1_trade:"Prior-year trade openness (pp)",
  debt_pct_gdp:"Debt ratio (pp of GDP)", L1_inf:"Prior-year inflation (pp)",
  L1_unemp:"Prior-year unemployment rate (pp)"
};
const binary = new Set(["onset","continue","collapse","redistribute","next_surplus"]);
const gaps = [
  ["Surplus onset","Do fiscal institutions predict entry into surplus after the macroeconomic cycle is accounted for?","onset","L1_fri"],
  ["First-year continuation","Do fiscal rules help turn a one-year surplus into a sustained spell?","continue","L1_fri"],
  ["Collapse and duration dependence","Does collapse risk vary with time already spent in surplus?","collapse","ldur"],
  ["Fiscal norms versus rules","Does the association between prior rhetoric and collapse vary with fiscal rules?","collapse","lag_ndi","L1_fri"],
  ["Surplus disposition","Does greater structural fiscal room shift the observed choice between saving and redistribution?","redistribute","structural_fb"],
  ["Distinct surplus regimes","Does prior surplus experience predict stronger fiscal discourse? This tests feedback. Establishing distinct regimes needs a separate model.","ndi_llm","prior_surplus"]
];
const finite = Number.isFinite;
const termLabel = term => term.split(" × ").map(key=>predictors[key] ?? key).join(" × ");
const one = value => value.toLocaleString("en-IE",{minimumFractionDigits:1,maximumFractionDigits:1});
const fmt = x => Number(x).toLocaleString("en-IE",{maximumSignificantDigits:4});
function el(tag, text, parent) {
  const node = document.createElement(tag);
  if (text !== null) node.textContent = text;
  if (parent) parent.append(node);
  return node;
}
function options(id, entries) {
  for (const [value, label] of entries) $(id).add(new Option(label, value));
}
const countries = codes.map(c => [c,name(c)]).sort((a,b) => a[1].localeCompare(b[1]));
options("country",countries);
options("compare",[["","None"], ...countries]);
options("outcome",Object.entries(outcomes));
options("predictor",Object.entries(predictors));
options("interaction",[["","None"], ...Object.entries(predictors)]);
$("country").value = "IRL";
$("compare").value = "SWE";
$("coverage").textContent = rows.length.toLocaleString("en-IE") + " country-years · " +
  codes.length + " countries · " + first + "–" + last;
for (const [id,value] of [["from",first],["to",last]]) {
  Object.assign($(id),{min:first,max:last,value});
}

const css=getComputedStyle(document.documentElement);
const C=key=>css.getPropertyValue("--"+key).trim();
const stateColour=state=>({D:C("deficit"),S1:C("surplus-1"),S2p:C("surplus")})[state]??C("muted");
const stateName={D:"Deficit",S1:"First-year surplus",S2p:"Established surplus"};
const FONT='12px "IBM Plex Sans","Segoe UI",system-ui,sans-serif';
function setupCanvas(canvas) {
  const {width,height}=canvas.getBoundingClientRect();
  const dpi=window.devicePixelRatio || 1;
  canvas.width=Math.round(width*dpi);canvas.height=Math.round(height*dpi);
  const ctx=canvas.getContext("2d");ctx.scale(dpi,dpi);
  ctx.font=FONT;ctx.textBaseline="middle";ctx.lineJoin="round";
  return {ctx,width,height};
}
function rule(ctx,xa,ya,xb,yb) {ctx.beginPath();ctx.moveTo(xa,ya);ctx.lineTo(xb,yb);ctx.stroke();}
function signed(v) {return (v>0?"+":"")+one(v);}
function keyRow(target,entries) {
  target.replaceChildren();
  for(const [label,colour] of entries) el("span",label,target).style.setProperty("--swatch",colour);
}

// Bar strip of the balance, shared by the hero and the Ireland walkthrough.
function balanceStrip(canvas,data,{dark=false,selected=null,floor=-20,debt=false}={}) {
  const {ctx,width,height}=setupCanvas(canvas);
  const span=data.map(d=>d.year), y0=Math.min(...span), y1=Math.max(...span);
  const values=data.map(d=>d.balance).filter(finite);
  const hi=Math.max(4,Math.ceil(Math.max(...values)/2)*2), lo=Math.max(floor,Math.min(-4,Math.floor(Math.min(...values)/2)*2));
  const left=40, right=debt?46:10, top=14, bottom=height-24;
  const slot=(width-left-right)/(y1-y0+1);
  const x=t=>left+slot*(t-y0+.5);
  const y=v=>top+(bottom-top)*(hi-Math.max(lo,Math.min(hi,v)))/(hi-lo);
  const ink=dark?"#9fb6c9":C("muted"), grid=dark?"#2b4a66":C("grid");
  const pos=dark?"#45c2b8":C("surplus"), neg=dark?"#e5789a":C("deficit");
  ctx.lineWidth=1;
  for(const v of [hi,0,lo]) {
    ctx.strokeStyle=v===0?(dark?"#7d97ae":"#9aa9b7"):grid;rule(ctx,left,y(v),width-right,y(v));
    ctx.fillStyle=ink;ctx.textAlign="right";ctx.fillText(v===0?"0":signed(v).replace(",0","").replace(".0","")+"%",left-6,y(v));
  }
  const w=Math.max(2,Math.min(22,slot*.68));
  if(debt) {
    const debts=data.filter(d=>finite(d.debt)), top2=Math.ceil(Math.max(...debts.map(d=>d.debt))/50)*50;
    const yd=v=>bottom-(bottom-top)*v/top2;
    ctx.strokeStyle=C("a");ctx.lineWidth=1.6;ctx.setLineDash([5,3]);ctx.beginPath();
    debts.forEach((d,i)=>i?ctx.lineTo(x(d.year),yd(d.debt)):ctx.moveTo(x(d.year),yd(d.debt)));ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle=C("a");ctx.textAlign="left";
    for(const v of [0,top2/2,top2]) ctx.fillText(v+"%",width-right+6,yd(v));
  }
  for(const d of data) {
    if(!finite(d.balance)) continue;
    const v=d.balance, X=x(d.year)-w/2;
    ctx.globalAlpha=selected!==null && d.year!==selected?.5:1;
    ctx.fillStyle=v>=0?pos:neg;
    ctx.fillRect(X,Math.min(y(0),y(v)),w,Math.max(1.5,Math.abs(y(v)-y(0))));
    ctx.globalAlpha=1;
    if(v<lo) {
      ctx.strokeStyle=dark?C("navy"):"#fff";ctx.lineWidth=2;
      rule(ctx,X-1,y(lo)-9,X+w+1,y(lo)-13);rule(ctx,X-1,y(lo)-4,X+w+1,y(lo)-8);
      ctx.fillStyle=dark?"#fff":C("ink");ctx.textAlign="left";ctx.font="600 "+FONT;
      ctx.fillText(one(v)+"%",X+w+4,y(lo)-6);ctx.font=FONT;
    }
  }
  if(selected!==null) {
    const d=data.find(r=>r.year===selected);
    if(d && finite(d.balance)) {
      ctx.strokeStyle=C("gilt");ctx.lineWidth=2;
      const top3=y(Math.max(0,d.balance)), base=y(Math.min(0,d.balance));
      ctx.strokeRect(x(d.year)-w/2-3,top3-3,w+6,Math.max(1.5,base-top3)+6);
    }
  }
  ctx.fillStyle=ink;ctx.textAlign="center";
  const every=slot<14?10:5;
  for(let t=Math.ceil(y0/every)*every;t<=y1;t+=every) ctx.fillText(t,x(t),height-9);
  if(y1%every) {ctx.fillStyle=dark?"#fff":C("ink");ctx.fillText(y1,x(y1),height-9);}
  return px=>Math.max(y0,Math.min(y1,Math.floor(y0+(px-left)/slot)));
}

// Country histories: one balance panel per country, then fitted transition risk.
function chart() {
  const series=$("series").value, probability="p_"+series, showFit=series!=="balance";
  const selected=[...new Set([$("country").value,$("compare").value].filter(Boolean))];
  const colours=[C("a"),C("b")];
  const data=selected.map(code=>rows.filter(r=>r.iso3c===code).sort((a,b)=>a.year-b.year));
  const canvas=$("canvas");
  canvas.style.height=(showFit?440:selected.length>1?380:260)+"px";
  const {ctx,width,height}=setupCanvas(canvas);
  const left=48,right=14, x=t=>left+(width-left-right)*(t-first+.5)/(last-first+1);
  const slot=(width-left-right)/(last-first+1), w=Math.max(2,Math.min(16,slot*.66));
  const shown=r=>toBase(r.iso3c,r.year,r.fiscal_balance);
  const values=data.flat().map(shown).filter(finite);
  const floor=-20, hi=Math.max(4,Math.ceil(Math.max(...values)/4)*4), lo=Math.max(floor,Math.min(-4,Math.floor(Math.min(...values)/4)*4));
  const fitHeight=showFit?150:0, gap=26;
  const panel=(height-24-fitHeight-(showFit?gap:0))/data.length;
  ctx.lineWidth=1;
  data.forEach((list,i)=>{
    const top=i*panel+22, bottom=(i+1)*panel-6;
    const y=v=>top+(bottom-top)*(hi-Math.max(lo,Math.min(hi,v)))/(hi-lo);
    ctx.font="600 13px "+FONT.split(" ").slice(1).join(" ");ctx.textAlign="left";ctx.fillStyle=colours[i];
    ctx.fillText(name(selected[i])+", balance % of "+baseLabel(selected[i]),left,top-11);ctx.font=FONT;
    for(const v of [hi,0,lo]) {
      ctx.strokeStyle=v===0?"#9aa9b7":C("grid");rule(ctx,left,y(v),width-right,y(v));
      ctx.fillStyle=C("muted");ctx.textAlign="right";ctx.fillText(v?(v>0?"+":"")+v+"%":"0",left-6,y(v));
    }
    for(const r of list) {
      const v=shown(r);
      if(!finite(v)) continue;
      const X=x(r.year)-w/2;
      ctx.fillStyle=stateColour(r.state);
      ctx.fillRect(X,Math.min(y(0),y(v)),w,Math.max(1.5,Math.abs(y(v)-y(0))));
      if(v<lo) {
        ctx.strokeStyle="#fff";ctx.lineWidth=2;rule(ctx,X-1,y(lo)-8,X+w+1,y(lo)-12);ctx.lineWidth=1;
        const label=one(v)+"%", tw=ctx.measureText(label).width;
        ctx.fillStyle="#fff";ctx.fillRect(X+w+2,y(lo)-14,tw+6,16);
        ctx.fillStyle=C("ink");ctx.textAlign="left";ctx.fillText(label,X+w+5,y(lo)-6);
      }
    }
  });
  if(showFit) {
    const top=height-24-fitHeight+14, bottom=height-40;
    const yp=v=>bottom-(bottom-top)*v;
    ctx.font="600 13px "+FONT.split(" ").slice(1).join(" ");ctx.fillStyle=C("ink");ctx.textAlign="left";
    ctx.fillText("Fitted probability, in sample",left,top-12);ctx.font=FONT;
    for(const v of [0,.5,1]) {ctx.strokeStyle=C("grid");rule(ctx,left,yp(v),width-right,yp(v));
      ctx.fillStyle=C("muted");ctx.textAlign="right";ctx.fillText(100*v+"%",left-6,yp(v));}
    ctx.strokeStyle="#cfd8e1";
    const background=new Map();
    for(const row of rows) {
      if(selected.includes(row.iso3c) || !finite(row[probability])) continue;
      const previous=background.get(row.iso3c);
      if(previous?.year===row.year-1) rule(ctx,x(previous.year),yp(previous[probability]),x(row.year),yp(row[probability]));
      background.set(row.iso3c,row);
    }
    data.forEach((list,i)=>{
      ctx.strokeStyle=ctx.fillStyle=colours[i];ctx.lineWidth=2.2;
      let previous=null;
      for(const r of list) {
        if(finite(r[probability])) {
          if(previous?.year===r.year-1) rule(ctx,x(previous.year),yp(previous[probability]),x(r.year),yp(r[probability]));
          ctx.beginPath();ctx.arc(x(r.year),yp(r[probability]),2.8,0,2*Math.PI);ctx.fill();previous=r;
        } else previous=null;
        if(r[series]===1) {ctx.lineWidth=3;rule(ctx,x(r.year),bottom+5+i*7,x(r.year),bottom+10+i*7);ctx.lineWidth=2.2;}
      }
    });
    ctx.lineWidth=1;
  }
  ctx.fillStyle=C("muted");ctx.textAlign="center";
  for(let t=Math.ceil(first/5)*5;t<=last;t+=width<500?10:5) ctx.fillText(t,x(t),height-9);
  keyRow($("legend"),[...selected.map((code,i)=>[name(code),colours[i]]),
    ["Deficit",C("deficit")],["First-year surplus",C("surplus-1")],["Established surplus",C("surplus")]]);
  const counts=data.map((list,i)=>{
    const risk=list.filter(r=>finite(r[series]));
    return name(selected[i])+" observed "+risk.filter(r=>r[series]===1).length+" of "+risk.length;
  });
  $("chart-hover").textContent="";
  canvas.onpointermove=event=>{
    const year=Math.max(first,Math.min(last,Math.floor(first+(event.offsetX-left)/slot)));
    $("chart-hover").textContent=year+". "+data.map((list,i)=>{
      const r=list.find(row=>row.year===year);
      return name(selected[i])+" "+(r && finite(shown(r))?signed(shown(r))+"% of "+baseLabel(r.iso3c)+", "+(stateName[r.state]||"state unknown").toLowerCase():"no balance recorded")+
        (showFit && finite(r?.[probability])?", fitted "+one(100*r[probability])+"%":"")+
        (showFit && r?.[series]===1?", event observed":"");
    }).join(". ")+".";
  };
  canvas.onpointerleave=()=>{$("chart-hover").textContent="";};
  const clipped=values.some(v=>v<floor)?" Bars below "+floor+"% are cut short and labelled with their value.":"";
  const gniNote=selected.includes("IRL") && irishBase==="gni"?" Ireland is shown against GNI*, which the CSO publishes from 1995. Other countries are shown against GDP, and every model fit uses GDP.":"";
  $("chart-note").textContent="Bars are coloured by fiscal state."+gniNote+clipped+(showFit?
    (transitions.find(t=>t.id===series)?.verified?
      " Grey lines show other countries’ in-sample fits. Ticks under the lower panel mark years where the transition happened. ":
      " The archived continuation fit could not be reproduced reliably, so only observed events are marked. ")+counts.join(". ")+".":"");
  writeTable("chart-table",["Country","Year","Balance","State",...(showFit?["In-sample fit","Observed event"]:[])],
    data.flat().map(r=>[name(r.iso3c),String(r.year),finite(shown(r))?one(shown(r))+"% of "+baseLabel(r.iso3c):null,stateName[r.state]??r.state,
      ...(showFit?[finite(r[probability])?one(100*r[probability])+"%":null,r[series]]:[])]));
}

function stateGrid() {
  const table=$("state-grid");
  table.replaceChildren();
  const lookup=new Map(rows.map(r=>[r.iso3c+":"+r.year,r]));
  const span=Array.from({length:last-first+1},(_,i)=>first+i);
  const head=el("tr",null,el("thead",null,table));
  el("th","",head);
  for (const year of span) el("th",year%5===0?String(year):"",head).scope="col";
  const body=el("tbody",null,table);
  for (const [code,label] of countries) {
    const row=el("tr",null,body);
    const heading=el("th",null,row);heading.scope="row";
    const button=el("button",label,heading);button.type="button";
    button.onclick=()=>{$("country").value=code;chart();$("history").scrollIntoView();};
    for (const year of span) {
      const r=lookup.get(code+":"+year);
      const cell=el("td","",row);
      cell.title=label+" "+year+": "+(r?.state?stateName[r.state]+(finite(toBase(code,year,r.fiscal_balance))?", "+signed(toBase(code,year,r.fiscal_balance))+"% of "+baseLabel(code):""):"not in panel");
      if(r?.state) cell.setAttribute("data-state",r.state);
    }
  }
  keyRow($("grid-key"),[["Deficit",C("deficit-tint")],["First-year surplus",C("surplus-1")],["Established surplus",C("surplus")],["Not in panel","#f1f4f7"]]);
}
stateGrid();
for(const id of ["country","compare","series"]) $(id).addEventListener("change",chart);
new ResizeObserver(chart).observe($("chart"));
$("download").onclick = () => {
  downloadCsv(rows,"fiscal-surplus-country-year.csv");
};
function downloadCsv(records, filename) {
  const headers = Object.keys(records[0]);
  const cell = v => v == null ? "" : '"' + String(v).replaceAll('"','""') + '"';
  const csv = [headers.join(","),...records.map(r => headers.map(k => cell(r[k])).join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const link = el("a",null,document.body);
  Object.assign(link,{href:url,download:filename});
  link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url),1000);
}

function average(values) {return values.reduce((a,b)=>a+b,0)/values.length;}
function dot(a,b) {return a.reduce((sum,v,i) => sum+v*b[i],0);}
function inverse(matrix) {
  const n = matrix.length;
  const a = matrix.map((row,i) => [...row,...Array.from({length:n},(_,j)=>Number(i===j))]);
  for(let i=0;i<n;i++) {
    let pivot=i;
    for(let j=i+1;j<n;j++) if(Math.abs(a[j][i])>Math.abs(a[pivot][i])) pivot=j;
    if(Math.abs(a[pivot][i])<1e-8) throw Error("Some terms are collinear or have no variation in this sample.");
    [a[i],a[pivot]]=[a[pivot],a[i]];
    const scale=a[i][i]; a[i]=a[i].map(v=>v/scale);
    for(let j=0;j<n;j++) if(j!==i) {
      const factor=a[j][i]; a[j]=a[j].map((v,k)=>v-factor*a[i][k]);
    }
  }
  return a.map(row=>row.slice(n));
}
function modelSample(data, spec) {
  const {outcome,predictor,interaction,adjust,within,from,to} = spec;
  if(outcome===predictor || outcome===interaction || predictor===interaction)
    throw Error("Choose different variables for the outcome, predictor and interaction.");
  if(!Number.isInteger(from) || !Number.isInteger(to) || from>to)
    throw Error("Enter a valid year range.");
  const vars = [predictor,...(interaction?[interaction]:[])];
  if(adjust) for(const key of ["L1_gdp","L1_gap"]) if(!vars.includes(key)) vars.push(key);
  const groups = new Map();
  for(const r of data) {
    if(r.iso3c===spec.exclude || r.year<from || r.year>to || ![outcome,...vars].every(k=>finite(r[k]))) continue;
    if(!groups.has(r.iso3c)) groups.set(r.iso3c,[]);
    const row = vars.map(k=>r[k]);
    if(interaction) row.push(r[predictor]*r[interaction]);
    groups.get(r.iso3c).push({x:row,y:r[outcome],key:r.iso3c+":"+r.year,record:r});
  }
  if(within) for(const [code,group] of groups) if(group.length<2) groups.delete(code);
  return {groups,vars};
}
function estimate(data, spec) {
  const {outcome,predictor,interaction,within}=spec;
  const {groups,vars}=modelSample(data,spec);
  const sample=[...groups.values()].flat(), n=sample.length, g=groups.size;
  if(n<15 || g<5) throw Error("Only "+n+" complete observations across "+g+" countries. This specification needs at least 15 observations and five countries.");
  const events=binary.has(outcome)?sample.reduce((s,r)=>s+r.y,0):null;
  if(events!==null && (events<5 || n-events<5))
    throw Error("The sample needs at least five events and five non-events. Found "+events+" events in "+n+" observations.");
  const k=sample[0].x.length;
  const centres=Array.from({length:k},(_,j)=>average(sample.map(r=>r.x[j])));
  const scales=centres.map((m,j)=>Math.sqrt(average(sample.map(r=>(r.x[j]-m)**2))));
  if(scales.some(s=>!finite(s)||s===0)) throw Error("At least one term is constant in the selected sample.");
  const fullK=k+(within?g:1);
  if(n<=fullK) throw Error("The specification has insufficient residual degrees of freedom.");
  const transformed = [...groups.values()].map(group=>{
    const means=within?centres.map((_,j)=>average(group.map(r=>r.x[j]))):centres;
    const meanY=within?average(group.map(r=>r.y)):0;
    return group.map(r=>{
      const x=r.x.map((v,j)=>(v-means[j])/scales[j]);
      return {x:within?x:[...x,1],y:r.y-meanY};
    });
  });
  const all=transformed.flat(), p=all[0].x.length;
  const columns=Array.from({length:p},(_,j)=>all.map(r=>r.x[j]));
  const bread=inverse(columns.map(a=>columns.map(b=>dot(a,b))));
  const xy=columns.map(a=>dot(a,all.map(r=>r.y)));
  const beta=bread.map(a=>dot(a,xy));
  const correction=g/(g-1)*(n-1)/(n-fullK);
  const scores=transformed.map(group=>{
    const out=Array(p).fill(0);
    for(const r of group) {
      const residual=r.y-dot(r.x,beta);
      r.x.forEach((v,j)=>{out[j]+=v*residual;});
    }
    return out;
  });
  const terms=[...vars,...(interaction?[predictor+" × "+interaction]:[])];
  const results=terms.map((term,j)=>{
    const effect=beta[j]/scales[j];
    const se=Math.sqrt(correction*scores.reduce((a,s)=>a+dot(bread[j],s)**2,0))/scales[j];
    return {term,effect,se,lower:effect-1.96*se,upper:effect+1.96*se};
  });
  let margins=null;
  if(interaction) {
    const j=terms.length-1, observed=sample.map(r=>r.record[interaction]).sort((a,b)=>a-b);
    const grid=[...new Set([0,.25,.5,.75,1].map(q=>observed[Math.round(q*(observed.length-1))]))];
    margins=grid.map(value=>{
      const effect=results[0].effect+value*results[j].effect;
      const se=Math.sqrt(correction*scores.reduce((sum,score)=>sum+
        (dot(bread[0],score)/scales[0]+value*dot(bread[j],score)/scales[j])**2,0));
      return {value,effect,lower:effect-1.96*se,upper:effect+1.96*se};
    });
  }
  return {results,n,g,events,margins,sample:sample.map(r=>r.record)};
}
function loadTest(question,outcome,predictor,interaction="",overrides={}) {
  for(const [id,value] of Object.entries({question,outcome,predictor,interaction,...overrides})) {
    if($(id).type==="checkbox") $(id).checked=value;
    else $(id).value=value;
  }
  run();
  $("lab").scrollIntoView();
}
function card(parent,title,description,action) {
  const box=el("article",null,parent);box.className="card";
  el("h3",title,box);el("p",description,box);
  if(action) {
    const button=el("button","Load and run",box);
    button.type="button";button.onclick=action;
  }
}
for(const [title,question,outcome,predictor,interaction] of gaps)
  card($("gap-cards"),title,question,()=>loadTest(question,outcome,predictor,interaction,
    {from:first,to:last,adjust:true,within:true}));
function readSpec() {
  return {
    outcome:$("outcome").value,predictor:$("predictor").value,
    interaction:$("interaction").value,from:Number($("from").value),to:Number($("to").value),
    adjust:$("adjust").checked,within:$("within").checked
  };
}
function suggest(spec, fit) {
  const target=$("followups");
  target.replaceChildren();
  const {outcome,predictor,interaction,within,from,to}=spec;
  const x=predictors[predictor], y=outcomes[outcome];
  const focal=fit?.results[interaction ? fit.results.length-1 : 0];
  const precise=focal && focal.lower*focal.upper>0;
  const pair=interaction ? x+" × "+predictors[interaction] : x;
  const effect = !focal ? "" : precise ?
    "The interval for "+pair+" excludes zero in this specification. " :
    "The interval for "+pair+" spans zero in this specification. ";
  card(target,within?"Between-country sensitivity":"Within-country sensitivity",
    effect+(within ? "Does the pattern also appear when comparing across countries?" :
      "Does the pattern survive adjustment for stable country differences?"),
    ()=>loadTest("Does the estimate for "+pair+" depend on country fixed effects?",outcome,predictor,interaction,{within:!within}));
  if(fit && fit.g>=8) {
    const omissions=[...new Set(fit.sample.map(r=>r.iso3c))].flatMap(code=>{
      try {
        const omitted=estimate(rows,{...spec,exclude:code});
        const term=omitted.results[interaction ? omitted.results.length-1 : 0];
        return [{code,change:Math.abs(term.effect-focal.effect),...term}];
      } catch {return [];}
    }).sort((a,b)=>b.change-a.change);
    if(omissions.length) {
      const code=omissions[0].code;
      const scale=binary.has(outcome)?100:1;
      $("exclusions").replaceChildren();
      const detail=el("details",null,$("exclusions"));
      el("summary","All single-country exclusions",detail);
      intervalFigure(detail,"Focal estimate with one country excluded",
        [["Full sample",scale*focal.effect,scale*focal.lower,scale*focal.upper],
          ...omissions.map(r=>[name(r.code)+" excluded",scale*r.effect,scale*r.lower,scale*r.upper])]);
      card(target,"Most influential country in this test",
        "Among estimable single-country exclusions, dropping "+name(code)+" moves the focal estimate furthest.",
        ()=>{
          $("pin").onclick();
          $("robust-change").value="drop";
          robustControls();
          $("robust-choice").value=code;
          $("common").checked=false;
          $("compare-test").onclick();
          $("comparison").scrollIntoView();
        });
    }
  }
  if(predictor==="lag_ndi" && binary.has(outcome)) {
    const alternative=outcome==="onset"?"collapse":"onset";
    card(target,"Does rhetoric work at a different stage?",
      "Test "+outcomes[alternative].toLowerCase()+" as an alternative outcome for prior-year fiscal discourse.",
      ()=>loadTest("Does prior discourse predict "+outcomes[alternative].toLowerCase()+"?",alternative,predictor));
    card(target,"Does experience shape rhetoric?",
      "Test whether accumulated surplus experience predicts the current discourse index.",
      ()=>loadTest("Does past surplus experience predict fiscal discourse?","ndi_llm","prior_surplus"));
  } else {
    const moderator=predictor==="L1_gap"?"L1_fri":"L1_gap";
    if(interaction!==moderator && outcome!==moderator)
      card(target,"Does the relationship depend on context?",
        "Test whether the "+x.toLowerCase()+" slope varies with "+predictors[moderator].toLowerCase()+".",
        ()=>loadTest("Does "+predictors[moderator].toLowerCase()+" change the slope?",outcome,predictor,moderator));
  }
  if(to-from>=10) {
    const midpoint=Math.floor((from+to)/2);
    const start=precise?midpoint+1:from, end=precise?to:midpoint;
    card(target,"Period sensitivity",
      "Re-estimate in "+start+"–"+end+" to check whether the pattern depends on the years sampled.",
      ()=>loadTest("Does the association with "+y.toLowerCase()+" persist in "+start+"–"+end+"?",outcome,predictor,interaction,{from:start,to:end}));
  }
}
const testLog=[];
function recordTest(spec,fit,error=null,kind="Test",question=$("question").value) {
  testLog.push({kind,question,spec,n:fit?.n??null,countries:fit?.g??null,events:fit?.events??null,
    results:fit?.results??null,error});
  writeTable("test-log",["Run","Question","Specification","Rows","Countries","Status"],
    testLog.map((r,i)=>[String(i+1)+" · "+r.kind,r.question||"Untitled",specLabel(r.spec),r.n,r.countries,r.error||"Estimated"]));
}
function run() {
  const spec=readSpec(), result=$("result");
  result.replaceChildren();
  let fit, failure=null;
  try {
    fit=estimate(rows,spec);
    const title=$("question").value.trim();
    if(title) el("h3",title,result);
    const controls=spec.adjust ? "lagged growth and output gap included" : "no growth or output-gap adjustment";
    const units=binary.has(spec.outcome) ? "percentage points of probability" : "outcome units";
    el("p",outcomes[spec.outcome]+" · "+spec.from+"–"+spec.to+" · "+
      (spec.within?"country fixed effects":"pooled OLS")+" · "+controls,result).className="trace";
    const count=el("p",fit.n+" observations across "+fit.g+" countries"+
      (fit.events===null?".":", including "+fit.events+" events.")+
      " Estimates and intervals are in "+units+" per unit of the term.",result);
    count.className="meta";
    const scale=binary.has(spec.outcome)?100:1;
    intervalFigure(result,"Coefficient estimates · "+units,
      fit.results.map(r=>[termLabel(r.term),scale*r.effect,scale*r.lower,scale*r.upper]));
    if(fit.margins) intervalFigure(result,"Marginal effect across the moderator · "+units,
      fit.margins.map(r=>[termLabel(spec.interaction)+" = "+fmt(r.value),scale*r.effect,scale*r.lower,scale*r.upper]));
    const table=el("table",null,el("div",null,result));
    table.parentElement.className="scroll";
    const head=el("tr",null,el("thead",null,table));
    for(const label of ["Term","Estimate","Clustered SE","95% interval"]) el("th",label,head).scope="col";
    const body=el("tbody",null,table);
    for(const r of fit.results) {
      const row=el("tr",null,body);
      for(const value of [termLabel(r.term),fmt(scale*r.effect),fmt(scale*r.se),
        fmt(scale*r.lower)+" to "+fmt(scale*r.upper)]) el("td",value,row);
    }
    if(fit.g<20) el("p","Inference is fragile with "+fit.g+" country clusters.",result).className="meta";
  } catch(error) {
    failure=error.message;
    el("p",failure,result).className="trace";
  }
  recordTest(spec,fit,failure);
  suggest(spec,fit);
}
$("test").onsubmit=event=>{event.preventDefault();run();};
$("outcome").value="collapse";
$("predictor").value="ldur";

const parliamentaryTests = [
  ["Rhetoric and fiscal stress","Does the discourse index rise after an output gap below −2 percentage points? The threshold measures cyclical stress.","ndi_llm","lagged_slack"],
  ["Fiscal councils and rhetoric","Does the prior presence of a fiscal council predict how parliament frames fiscal choices?","ndi_llm","L1_fc"],
  ["Domestic and external norms","Does IMF surveillance language in the prior year predict domestic fiscal rhetoric?","ndi_llm","lag_nfi_llm"],
  ["Norms and the cycle","Does lagged fiscal discourse predict collapse differently when the lagged output gap is higher?","collapse","lag_ndi","L1_gap"],
  ["Discourse and continued surplus","Does earlier rhetoric predict first-year continuation? The live test uses observed continuation outcomes.","continue","lag_ndi"],
  ["Norms, rules and disposition","Does the relationship between the composite norms measure and redistribution depend on rule strength?","redistribute","lag_norm_bridge_llm","L1_fri"],
  ["Next-year surplus","Does the composite norms measure predict next-year surplus? The archived out-of-country test is shown above.","next_surplus","lag_norm_bridge_llm"],
  ["Keyword versus LLM measurement","Does a keyword-based discourse measure predict collapse? The complete-case sample may differ from the LLM test.","collapse","lag_ndi_kw"]
];
for (const [title,question,outcome,predictor,interaction] of parliamentaryTests)
  card($("parliament-tests"),title,question,()=>loadTest(question,outcome,predictor,interaction,
    {from:first,to:last,adjust:true,within:true}));

function writeTable(target,headers,records) {
  const table=typeof target==="string"?$(target):target;
  table.replaceChildren();
  const head=el("tr",null,el("thead",null,table));
  for (const label of headers) el("th",label,head).scope="col";
  const body=el("tbody",null,table);
  for (const record of records) {
    const row=el("tr",null,body);
    for (const value of record) el("td",finite(value)?fmt(value):value ?? "Unavailable",row);
  }
}
$("speech-coverage").textContent=parliament.classified.toLocaleString("en-IE")+" classified speeches underpin the focused Ireland, New Zealand and Singapore datasets. The broader series uses a separate coding method and country sample.";
writeTable("office-results",["Specification","Coefficient","95% interval","Speeches","Year clusters"],
  parliament.archive_tests.map(r=>[r.model,r.estimate,fmt(r.lower)+" to "+fmt(r.upper),r.n,r.clusters]));
writeTable("forecast-results",["Sample","Measure","Penalty","Observations","Countries","Brier gain","95% interval"],
  parliament.forecast.map(r=>[r.sample,r.model,r.penalty,r.n,r.countries,r.brier_gain,fmt(r.lower)+" to "+fmt(r.upper)]));
const notes = {
  annual:"The solid blue line is the main annual index and the dashed gold line is the alternative classifier. The main index weights each speech’s appropriateness score by its probability of being substantive.",
  quarterly:"Quarterly main index, weighted by substantive speech probability. Breaks indicate missing quarters.",
  office:"The solid blue line is government and the dashed gold line is opposition. These are descriptive annual averages using audited Irish office labels. Singapore has no office-status field.",
  broad:"Broad historical LLM discourse index. Its coding and scale differ from the focused three-country classifier."
};
function parliamentChart() {
  const source=$("parliament-source").value, code=$("parliament-country").value;
  const records=parliament[source].filter(r=>r.iso3c===code);
  const xValue=r=>source==="quarterly"?Number(r.quarter.slice(0,4))+(Number(r.quarter.at(-1))-1)/4:r.year;
  const series=source==="office"?
    ["Government","Opposition"].map(status=>records.filter(r=>r.status===status).map(r=>[xValue(r),r.ndi])) :
    [records.map(r=>[xValue(r),source==="broad"?r.ndi_llm:r.ndi])];
  if(source==="annual") series.push(records.map(r=>[xValue(r),r.ndi_external]));
  const canvas=$("parliament-chart"), {width,height}=canvas.getBoundingClientRect();
  const dpi=window.devicePixelRatio || 1;
  canvas.width=width*dpi;canvas.height=height*dpi;
  const ctx=canvas.getContext("2d");ctx.scale(dpi,dpi);
  const times=records.map(xValue), start=Math.min(...times), end=Math.max(...times);
  const x=t=>49+(width-66)*(t-start)/Math.max(end-start,1);
  const values=[...series.flatMap(points=>points.map(([,v])=>v)),
    ...(source==="annual" || source==="quarterly"?records.flatMap(r=>[r.ndi_ci_low,r.ndi_ci_high]):[])].filter(finite);
  const min=Math.min(...values),max=Math.max(...values),pad=Math.max(.005,(max-min)*.08);
  const lo=Math.max(0,min-pad),hi=Math.min(1,max+pad);
  const y=v=>14+(height-46)*(hi-v)/(hi-lo);
  ctx.font=FONT;ctx.textBaseline="middle";
  const line=(xa,ya,xb,yb)=>{ctx.beginPath();ctx.moveTo(xa,ya);ctx.lineTo(xb,yb);ctx.stroke();};
  ctx.fillStyle=C("surplus-tint");
  for(const row of rows) if(row.iso3c===code && row.surplus===1 && row.year+1>start && row.year<=end) {
    const left=x(Math.max(start,row.year)),right=x(Math.min(end,row.year+1));
    ctx.fillRect(left,14,right-left,height-46);
  }
  if(source==="annual" || source==="quarterly") {
    const sorted=records.filter(r=>finite(r.ndi_ci_low)&&finite(r.ndi_ci_high)).sort((a,b)=>xValue(a)-xValue(b));
    ctx.fillStyle=C("a")+"33";
    for(let i=1;i<sorted.length;i++) {
      const a=sorted[i-1],b=sorted[i];
      if(xValue(b)-xValue(a)!==(source==="quarterly"?.25:1))continue;
      ctx.beginPath();ctx.moveTo(x(xValue(a)),y(a.ndi_ci_low));ctx.lineTo(x(xValue(b)),y(b.ndi_ci_low));
      ctx.lineTo(x(xValue(b)),y(b.ndi_ci_high));ctx.lineTo(x(xValue(a)),y(a.ndi_ci_high));ctx.closePath();ctx.fill();
    }
  }
  for(let i=0;i<=4;i++) {
    const v=lo+(hi-lo)*i/4;
    ctx.strokeStyle=C("grid");line(49,y(v),width-17,y(v));
    ctx.fillStyle=C("muted");ctx.fillText(v.toFixed(2),10,y(v));
  }
  ctx.textAlign="center";
  const step=Math.max(1,Math.ceil((end-start)/Math.max(3,Math.floor(width/85))));
  for(let t=Math.ceil(start);t<=end;t+=step) ctx.fillText(t,x(t),height-12);
  for (const [i,points] of series.entries()) {
    ctx.fillStyle=ctx.strokeStyle=[C("a"),C("b")][i];ctx.lineWidth=2;
    let prev=null;
    ctx.setLineDash(i?[4,3]:[]);
    for(const [t,v] of points.sort((a,b)=>a[0]-b[0])) {
      if(!finite(v)){prev=null;continue;}
      if(prev && t-prev[0]===(source==="quarterly"?0.25:1)) line(x(prev[0]),y(prev[1]),x(t),y(v));
      ctx.beginPath();ctx.arc(x(t),y(v),3,0,2*Math.PI);if(i)ctx.stroke();else ctx.fill();prev=[t,v];
    }
  }
  ctx.setLineDash([]);
  const headers=Object.keys(records[0] || {});
  writeTable("parliament-data",headers,records.map(r=>headers.map(k=>r[k]===true?"Yes":r[k]===false?"No":r[k])));
  const labels={annual:["Main index","Alternative classifier"],quarterly:["Main index"],office:["Government","Opposition"],broad:["Broad historical index"]}[source];
  keyRow($("parliament-key"),[...labels.map((label,i)=>[label,[C("a"),C("b")][i]]),...(source==="annual"||source==="quarterly"?[["Interval",C("a")+"55"]]:[]),["Surplus year",C("surplus-tint")]]);
  $("parliament-note").textContent=notes[source]+" Pale teal bands mark surplus years in the historical panel where available. The main-series ribbon shows the supplied interval where available. The CSV contains every country in the selected dataset.";
}
function parliamentCountries() {
  const current=$("parliament-country").value;
  const available=[...new Set(parliament[$("parliament-source").value].map(r=>r.iso3c))];
  $("parliament-country").replaceChildren();
  options("parliament-country",available.map(c=>[c,c==="SGP"?"Singapore":name(c)]).sort((a,b)=>a[1].localeCompare(b[1])));
  $("parliament-country").value=available.includes(current)?current:available.includes("IRL")?"IRL":available[0];
  parliamentChart();
}
$("parliament-source").onchange=parliamentCountries;
$("parliament-country").onchange=parliamentChart;
$("parliament-download").onclick=()=>{
  const source=$("parliament-source").value;
  downloadCsv(parliament[source],"parliamentary-rhetoric-"+source+".csv");
};
parliamentCountries();
new ResizeObserver(parliamentChart).observe($("parliament-chart"));

const nextQuestion="Does the prior discourse index predict next-year surplus?";
const openNext=()=>loadTest(nextQuestion,"next_surplus","lag_ndi","",{from:first,to:last,adjust:true,within:true});
$("irish-test").onclick=openNext;
const irish=irelandFiscal.map(fiscal=>{
  const model=rows.find(row=>row.iso3c==="IRL" && row.year===fiscal.year);
  return {...model,...fiscal,gfs_balance:fiscal.fiscal_balance_pct_gdp,
    gfs_next:finite(fiscal.fiscal_balance_pct_gdp) && finite(fiscal.change_fiscal_balance_pct_gdp)?
      fiscal.fiscal_balance_pct_gdp+fiscal.change_fiscal_balance_pct_gdp:null};
});
options("irish-year",irish.map(r=>[String(r.year),String(r.year)]));
$("irish-year").value="2019";
// Converts a WEO ratio and its forward change to the chosen denominator.
const irishRatio=(r,level)=>toBase("IRL",r.year,r[level]);
const irishChange=(r,level,change)=>{
  if(!finite(r[level]) || !finite(r[change])) return null;
  const now=toBase("IRL",r.year,r[level]), next=toBase("IRL",r.year+1,r[level]+r[change]);
  return finite(now) && finite(next)?next-now:null;
};
const irishSeries=()=>irish.map(r=>({year:r.year,balance:irishRatio(r,"gfs_balance"),debt:irishRatio(r,"debt_pct_gdp")})).filter(r=>finite(r.balance));
const heroDefault=()=>"Ireland’s general government balance, % of "+baseLabel("IRL")+". Select a year to open it below.";
const pickYear=(canvas,toYear)=>event=>{
  const year=toYear(event.offsetX);
  if(!irish.some(r=>r.year===year)) return;
  $("irish-year").value=String(year);irelandStory();
};
function drawIrishStrip() {
  const series=irishSeries();
  const toYear=balanceStrip($("irish-strip"),series,{selected:Number($("irish-year").value),debt:true});
  $("irish-strip").onclick=pickYear($("irish-strip"),toYear);
  $("irish-strip").onpointermove=event=>{
    const r=series.find(d=>d.year===toYear(event.offsetX));
    $("irish-strip").title=r?r.year+": balance "+signed(r.balance)+"% of "+baseLabel("IRL")+(finite(r.debt)?", gross debt "+one(r.debt)+"%":""):"";
  };
}
function drawHero() {
  const hero=$("hero-stripe");
  const series=irishSeries();
  const toYear=balanceStrip(hero,series,{dark:true});
  $("hero-caption").textContent=heroDefault();
  hero.onclick=event=>{pickYear(hero,toYear)(event);$("ireland").scrollIntoView();};
  hero.onpointermove=event=>{
    const r=series.find(d=>d.year===toYear(event.offsetX));
    const unit="% of "+baseLabel("IRL");
    $("hero-caption").textContent=r?r.year+". Balance "+signed(r.balance)+unit+(finite(r.debt)?", gross debt "+one(r.debt)+unit:"")+". Select to open this year below.":heroDefault();
  };
  hero.onpointerleave=()=>{$("hero-caption").textContent=heroDefault();
  };
}
keyRow($("irish-key"),[["Surplus",C("surplus")],["Deficit",C("deficit")],["Gross debt, right axis",C("a")],["Selected year",C("gilt")]]);
new ResizeObserver(drawHero).observe($("hero-stripe"));
new ResizeObserver(drawIrishStrip).observe($("irish-strip"));
function irelandStory() {
  drawIrishStrip();
  const r=irish.find(row=>row.year===Number($("irish-year").value));
  const discourse=parliament.annual.find(row=>row.iso3c==="IRL" && row.year===r.year);
  const ratio=v=>finite(v)?signed(v)+"% of "+baseLabel("IRL"):null;
  const change=v=>finite(v)?one(v)+" percentage points":null;
  writeTable("irish-data",["What to look for","What the records show"],[
    ["Fiscal position in "+r.year,ratio(irishRatio(r,"gfs_balance"))],
    ["Fiscal position in "+(r.year+1),ratio(toBase("IRL",r.year+1,r.gfs_next))],
    ["Gross debt in "+r.year,finite(irishRatio(r,"debt_pct_gdp"))?one(irishRatio(r,"debt_pct_gdp"))+"% of "+baseLabel("IRL"):null],
    ["Change in debt ratio by "+(r.year+1),change(irishChange(r,"debt_pct_gdp","change_debt_pct_gdp"))],
    ["Change in expenditure ratio by "+(r.year+1),change(irishChange(r,"expenditure_pct_gdp","change_expenditure_pct_gdp"))],
    ["Change in revenue ratio by "+(r.year+1),change(irishChange(r,"revenue_pct_gdp","change_revenue_pct_gdp"))],
    ["Revised disposition coding",r.redistribute===0?"Save":r.redistribute===1?"Redistribute":null],
    ["Parliamentary discourse",discourse?fmt(discourse.ndi)+" across "+discourse.speeches.toLocaleString("en-IE")+" classified speeches":null],
    ["Paper 1 onset probability (in-sample fit)",finite(r.p_onset)?fmt(100*r.p_onset)+"%":null],
    ["Paper 1 collapse probability (in-sample fit)",finite(r.p_collapse)?fmt(100*r.p_collapse)+"%":null],
    ["Available to the live prediction test",[r.next_surplus,r.lag_ndi,r.L1_gdp,r.L1_gap].every(finite)?"Yes, before country and year filters":"At least one required field is unavailable"]
  ]);
}
$("irish-year").onchange=irelandStory;
$("irish-base").onchange=()=>{irishBase=$("irish-base").value;drawHero();irelandStory();chart();stateGrid();};
irelandStory();
$("irish-history").onclick=()=>{$("country").value="IRL";$("series").value="balance";chart();};
$("irish-rhetoric").onclick=()=>{$("parliament-source").value="annual";parliamentCountries();$("parliament-country").value="IRL";parliamentChart();};
const papers=[
  ["1. Surplus duration","Does collapse risk change as a surplus ages? In the archived adjusted comparison, the estimate changes sign when country effects are added. Both intervals include zero.","#history","Explore transition charts",()=>loadTest("Does collapse risk vary with surplus duration?","collapse","ldur")],
  ["2. Surplus disposition","What happens to fiscal room? In the archived country-effects model, a stronger structural balance was associated with a larger subsequent fall in the debt ratio.","#ireland","Inspect Irish fiscal changes",()=>loadTest("Does structural fiscal room predict next-year debt reduction?","change_debt_pct_gdp","structural_fb")],
  ["3. Norms versus rules","The Ireland–Singapore case study argues that Singapore’s norm of reserve accumulation preceded formal constitutional protection. The parliamentary series lets readers inspect how each country talks about fiscal choices.","#parliament","Explore the rhetoric charts",()=>loadTest("Does rule strength change the relationship between rhetoric and collapse?","collapse","lag_ndi","L1_fri")],
  ["4. Measuring fiscal norms","Does the discourse signal travel across countries? The archived common-sample LLM Brier-gain intervals include zero at all three penalties.","#parliament","Inspect archived prediction results",openNext]
];
function paperEvidence(box,index) {
  const effects=parliament.paper_estimates;
  let points=[],caption="";
  if(index===1) {
    points=effects.filter(r=>r.paper===1 && ["Pooled adjusted","Country fixed effects"].includes(r.model))
      .map(r=>[r.model,r.estimate*100,r.lower*100,r.upper*100]);
    caption="Established versus first-year surplus · collapse risk in percentage points";
  }
  if(index===2) {
    points=effects.filter(r=>r.paper===2 && r.term==="structural_room" && r.model.endsWith("next_change_debt_pct_gdp"))
      .map(r=>[r.model.split(" next_change")[0],r.estimate,r.lower,r.upper]);
    caption="Next-year debt-ratio change per standard deviation of structural balance";
  }
  if(index===3) {
    const year=2019;
    points=parliament.annual.filter(r=>["IRL","SGP"].includes(r.iso3c) && r.year===year)
      .map(r=>[r.iso3c==="IRL"?"Ireland":"Singapore",r.ndi,r.ndi_ci_low,r.ndi_ci_high]);
    caption="Illustrative annual discourse scores in "+year+" · focused classifier";
  }
  if(index===4) {
    points=parliament.forecast.filter(r=>r.sample==="Common coverage" && r.penalty===0.05)
      .map(r=>[r.model,r.brier_gain,r.lower,r.upper]);
    caption="Out-of-country Brier gain · common sample, penalty 0.05";
  }
  intervalFigure(box,caption,points,index!==3);
}
function intervalFigure(box,caption,points,showZero=true) {
  if(!points.length) return;
  const figure=el("figure",null,box);figure.className="evidence";
  el("figcaption",caption,figure);
  const min=Math.min(...points.map(r=>r[2])),max=Math.max(...points.map(r=>r[3]));
  const span=max-min||1;
  const low=(showZero?Math.min(0,min):min)-span*.03, high=(showZero?Math.max(0,max):max)+span*.03;
  const pos=v=>100*(v-low)/(high-low)+"%";
  for(const [label,estimate,lower,upper] of points) {
    el("div",label+" "+fmt(estimate)+" ("+fmt(lower)+" to "+fmt(upper)+")",figure);
    const track=el("div",null,figure);track.className="effect-track";
    if(showZero) el("em",null,track).style.left=pos(0);
    const interval=el("i",null,track);
    interval.style.left=pos(lower);interval.style.right=100-parseFloat(pos(upper))+"%";
    el("b",null,track).style.left=pos(estimate);
  }
  const axis=el("div",null,figure);axis.className="axis";
  el("span",fmt(low),axis);
  if(showZero) {const zero=el("span","0",axis);zero.className="zero";zero.style.left=pos(0);}
  el("span",fmt(high),axis);
}
for(const [title,description,href,label,action] of papers) {
  const box=el("article",null,$("paper-cards"));box.className="card";
  el("h3",title,box);el("p",description,box);
  paperEvidence(box,Number(title[0]));
  const link=el("a",label,el("p",null,box));link.href=href;
  if(title.startsWith("4")) link.onclick=()=>$("forecast-results").closest("details").open=true;
  const button=el("button","Open related test",box);button.type="button";button.onclick=action;
}

const outcomeAliases=[
  ["continue",/first.year|second year|continuation|survive the first/],
  ["collapse",/collapse|return to deficit|end of (?:a|the) surplus/],
  ["onset",/onset|entry|enter(?:ing)? (?:a )?surplus/],
  ["redistribute",/redistribut|saving versus|disposition/],
  ["next_surplus",/next.year surplus|surplus next year/],
  ["change_debt_pct_gdp",/debt reduction|debt ratio change|change in debt/],
  ["ndi_llm",/rhetoric|discourse/]
];
const predictorAliases=[
  ["lag_ndi_kw",/keyword/],["lag_ndi",/rhetoric|discourse/],
  ["L1_fri",/fiscal rules?|rule strength/],["L1_fc",/fiscal councils?/],
  ["L1_gap",/output gap|business cycle/],["L1_gdp",/growth/],
  ["ldur",/duration|age of|how long|surplus ages/],
  ["structural_fb",/structural (?:balance|fiscal room)|fiscal room/],
  ["lag_debt",/prior debt|lagged debt/]
];
$("interpret").onclick=()=>{
  const question=$("question").value.toLowerCase();
  const outcome=outcomeAliases.find(([,pattern])=>pattern.test(question))?.[0];
  const matches=predictorAliases.filter(([key,pattern])=>pattern.test(question) &&
    !(outcome==="ndi_llm" && key==="lag_ndi")).map(([key])=>key);
  if(!outcome || !matches.length || matches.length>2 ||
      (outcome==="ndi_llm" && question.search(/rhetoric|discourse/) < question.search(/predict|explain|affect/))) {
    $("mapping").textContent="The wording does not identify a supported outcome and predictor clearly. Select them below. For persistence, choose first-year continuation or established-surplus collapse.";
    return;
  }
  $("outcome").value=outcome;
  $("predictor").value=matches[0];
  $("interaction").value=matches.length===2 && /interact|depend|vary|differ|moderate/.test(question)?matches[1]:"";
  $("mapping").textContent="Proposed outcome: "+outcomes[outcome]+". Predictor: "+predictors[matches[0]]+
    ($("interaction").value?". Interaction: "+predictors[$("interaction").value]:"")+
    ". Review the controls and select Run test.";
};

let pinned, pinnedQuestion, comparison;
const transitionOutcomes=new Set(["onset","continue","collapse","next_surplus"]);
const rowKey=r=>r.iso3c+":"+r.year;
function weoThreshold(data,threshold) {
  const lookup=new Map(data.map(r=>[rowKey(r),r]));
  return data.map(r=>{
    const current=r.gfs_balance, next=r.gfs_next, prior=r.gfs_prior;
    const valid=finite(current) && finite(next), surplus=current>=threshold;
    const established=valid && surplus && finite(prior) && prior>=threshold;
    let duration=0;
    if(established) {
      let year=r.year;
      let previous=lookup.get(r.iso3c+":"+year)?.gfs_prior;
      while(finite(previous) && previous>=threshold) {
        duration++;year--;previous=lookup.get(r.iso3c+":"+year)?.gfs_prior;
      }
      if(!finite(previous)) duration=null;
    }
    return {...r, onset:valid&&!surplus?Number(next>=threshold):null,
      continue:valid&&surplus&&finite(prior)&&prior<threshold?Number(next>=threshold):null,
      collapse:established?Number(next<threshold):null,
      next_surplus:valid?Number(next>=threshold):null,
      ldur:duration===null?null:Math.log1p(duration)};
  });
}
function specLabel(spec) {
  return [outcomes[spec.outcome],predictors[spec.predictor],
    spec.interaction?"Interaction with "+predictors[spec.interaction]:null,
    spec.from+"–"+spec.to,spec.within?"Country effects":"Pooled",
    spec.adjust?"Macro controls":"No macro controls",
    spec.exclude?"Excludes "+name(spec.exclude):null,
    finite(spec.threshold)?"IMF WEO surplus threshold "+spec.threshold+"% of GDP":null].filter(Boolean).join(" · ");
}
function robustControls() {
  const change=$("robust-change").value;
  $("robust-choice").hidden=change!=="drop";
  $("robust-number").hidden=!["from","to","threshold"].includes(change);
  $("robust-value-label").hidden=$("robust-choice").hidden && $("robust-number").hidden;
  Object.assign($("robust-number"),change==="threshold"?
    {step:0.1,min:-10,max:10,value:0.5}:
    {step:1,min:first,max:last,value:change==="to"?(pinned?.to??last)-5:(pinned?.from??first)+5});
}
options("robust-choice",countries);
$("robust-choice").value="IRL";
$("robust-change").onchange=robustControls;
robustControls();
$("pin").onclick=()=>{
  pinned=readSpec();
  pinnedQuestion=$("question").value;
  $("pinned").textContent="Pinned: "+specLabel(pinned);
  $("comparison").replaceChildren();
  $("export-test").disabled=true;
  robustControls();
};
function comparisonSpec(base,change) {
  const revised={...base};
  if(change==="within" || change==="adjust") revised[change]=!base[change];
  if(change==="drop") revised.exclude=$("robust-choice").value;
  if(change==="from" || change==="to" || change==="threshold") {
    const input=$("robust-number");
    if(!input.value || !input.checkValidity()) throw Error("Enter a valid comparison value.");
    revised[change]=Number(input.value);
  }
  if(change==="measure") {
    const pairs={lag_ndi:"lag_ndi_kw",lag_ndi_kw:"lag_ndi",lag_norm_bridge_llm:"lag_norm_bridge_kw",lag_norm_bridge_kw:"lag_norm_bridge_llm"};
    if(!pairs[base.predictor]) throw Error("Pin a discourse or composite norms predictor to switch measurement methods.");
    revised.predictor=pairs[base.predictor];
  }
  if(change==="threshold") {
    if(!transitionOutcomes.has(base.outcome)) throw Error("Choose a surplus transition or next-year surplus to vary the threshold.");
    base.threshold=0;
  }
  return revised;
}
function compareModels(base,revised,common) {
  const specs=[base,revised];
  let panels=specs.map(s=>finite(s.threshold)?weoThreshold(rows,s.threshold):rows);
  if(common) {
    const keys=panels.map((panel,i)=>new Set([...modelSample(panel,specs[i]).groups.values()].flat().map(r=>r.key)));
    const commonRows=panels[0].filter(r=>keys.every(set=>set.has(rowKey(r))));
    const counts=new Map();
    for(const row of commonRows) counts.set(row.iso3c,(counts.get(row.iso3c)??0)+1);
    const keep=new Set(commonRows.filter(r=>!specs.some(s=>s.within) || counts.get(r.iso3c)>=2).map(rowKey));
    panels=panels.map(panel=>panel.filter(r=>keep.has(rowKey(r))));
  }
  return specs.map((spec,i)=>{
    try {return {spec,fit:estimate(panels[i],spec)};}
    catch(error) {return {spec,error:error.message};}
  });
}
$("compare-test").onclick=()=>{
  const target=$("comparison");
  target.replaceChildren();
  $("export-test").disabled=true;
  try {
    const base={...(pinned??readSpec())},change=$("robust-change").value;
    const revised=comparisonSpec(base,change),common=$("common").checked;
    const models=compareModels(base,revised,common);
    const question=pinnedQuestion??$("question").value;
    for(const [index,model] of models.entries()) recordTest(model.spec,model.fit,model.error,
      index?"Revised comparison":"Original comparison",question);
    comparison={question,change,common,models};
    const results=models.map((model,i)=>{
      const {fit,spec,error}=model;
      const focal=fit?.results[spec.interaction?fit.results.length-1:0];
      const factor=binary.has(spec.outcome)?100:1;
      return [i?"Revised":"Original",specLabel(spec),fit?.n,fit?.g,fit?.events,
        focal?fmt(factor*focal.effect):null,focal?fmt(factor*focal.lower)+" to "+fmt(factor*focal.upper):error];
    });
    const suffix=common && change==="drop"?" Both estimates exclude the selected country on the common sample. Turn off the common sample to see the effect of excluding it.":"";
    el("p",(common?"Common country-years. ":"Each model uses its available country-years. ")+
      (change==="threshold"?"Both specifications reconstruct fiscal states from the same IMF WEO series. ":"")+
      (binary.has(base.outcome)?"Effects are in percentage points per unit of the focal term. ":"Effects are in outcome units per unit of the focal term. ")+suffix,target);
    const scale=binary.has(base.outcome)?100:1;
    intervalFigure(target,"Original and revised focal estimates",models.flatMap(({spec,fit},i)=>{
      const r=fit?.results[spec.interaction?fit.results.length-1:0];
      return r?[[i?"Revised":"Original",scale*r.effect,scale*r.lower,scale*r.upper]]:[];
    }));
    const table=el("table",null,el("div",null,target));table.id="comparison-table";
    table.parentElement.className="scroll";
    writeTable(table,["Model","Specification","Rows","Countries","Events","Effect","95% interval or sample issue"],results);
    $("export-test").disabled=false;
  } catch(error) {el("p",error.message,target);}
};
$("export-test").onclick=()=>{
  const payload=new Blob([JSON.stringify({...comparison,sessionLog:testLog},null,2)],{type:"application/json"});
  const url=URL.createObjectURL(payload),link=el("a",null,document.body);
  Object.assign(link,{href:url,download:"fiscal-hypothesis-comparison.json"});
  link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
};

run();
