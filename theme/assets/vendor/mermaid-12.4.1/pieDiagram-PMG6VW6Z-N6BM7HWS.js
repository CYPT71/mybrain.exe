import{a as le}from"./chunk-XSVQPOHZ.js";import{a as oe}from"./chunk-IJJ2FZNT.js";import"./chunk-4IBXFFA6.js";import"./chunk-QRGLLPZO.js";import"./chunk-ET2RAQ4R.js";import"./chunk-UCJY5JMR.js";import"./chunk-CK6RJILO.js";import"./chunk-MSUEY7TA.js";import"./chunk-VWOPAL4G.js";import"./chunk-YD7R6IXS.js";import"./chunk-J4ZX324A.js";import"./chunk-NUNPFWN3.js";import"./chunk-AVPEYLTY.js";import"./chunk-PFPEAZAT.js";import"./chunk-X3EFGVT7.js";import"./chunk-W5TPYUNP.js";import"./chunk-CD4FJ7VQ.js";import"./chunk-YUAROJF4.js";import{a as ae}from"./chunk-HT2L2OY2.js";import{o as re,p as ie}from"./chunk-G73M3QAV.js";import"./chunk-EZASCH5I.js";import{$ as Q,T as q,Y as G,Z as J,_ as K,aa as U,ba as Z,ca as ee,da as te,q as _}from"./chunk-QQO5OJ7Q.js";import{F as z,I as Y,b as T,m as X}from"./chunk-VWOH7T3H.js";import{a as o}from"./chunk-3CUUWSNK.js";var se=_.pie,F={sections:new Map,showData:!1,config:se},k=F.sections,H=F.showData,we=structuredClone(se),$e=o(()=>structuredClone(we),"getConfig"),Se=o(()=>{k=new Map,H=F.showData,G()},"clear"),ve=o(({label:e,value:a})=>{if(a<0)throw new Error(`"${e}" has invalid value: ${a}. Negative values are not allowed in pie charts. All slice values must be >= 0.`);k.has(e)||(k.set(e,a),T.debug(`added new section: ${e}, with value: ${a}`))},"addSection"),be=o(()=>k,"getSections"),ye=o(e=>{H=e},"setShowData"),Ce=o(()=>H,"getShowData"),ne={getConfig:$e,clear:Se,setDiagramTitle:Z,getDiagramTitle:ee,setAccTitle:J,getAccTitle:K,setAccDescription:Q,getAccDescription:U,addSection:ve,getSections:be,setShowData:ye,getShowData:Ce},Te=o((e,a)=>{le(e,a),a.setShowData(e.showData),e.sections.map(a.addSection)},"populateDb"),ke={parse:o(async e=>{let a=await oe("pie",e);T.debug(a),Te(a,ne)},"parse")},De=o(e=>`
  .pieCircle{
    stroke: ${e.pieStrokeColor};
    stroke-width : ${e.pieStrokeWidth};
    opacity : ${e.pieOpacity};
  }
  .pieCircle.highlighted{
    scale: 1.05;
    opacity: 1;
  }
  .pieCircle.highlightedOnHover:hover{
    transition-duration: 250ms;
    scale: 1.05;
    opacity: 1;
  }
  .pieOuterCircle{
    stroke: ${e.pieOuterStrokeColor};
    stroke-width: ${e.pieOuterStrokeWidth};
    fill: none;
  }
  .pieTitleText {
    text-anchor: middle;
    font-size: ${e.pieTitleTextSize};
    fill: ${e.pieTitleTextColor};
    font-family: ${e.fontFamily};
  }
  .slice {
    font-family: ${e.fontFamily};
    fill: ${e.pieSectionTextColor};
    font-size:${e.pieSectionTextSize};
    // fill: white;
  }
  .legend text {
    fill: ${e.pieLegendTextColor};
    font-family: ${e.fontFamily};
    font-size: ${e.pieLegendTextSize};
  }
`,"getStyles"),Ae=De,Oe=o(e=>{let a=[...e.values()].reduce((p,h)=>p+h,0),B=[...e.entries()].map(([p,h])=>({label:p,value:h})).filter(p=>p.value/a*100>=1);return Y().value(p=>p.value).sort(null)(B)},"createPieArcs"),Me=o((e,a,B,p)=>{T.debug(`rendering pie chart
`+e);let h=p.db,P=te(),g=ie(h.getConfig(),P.pie),W=40,i=18,n=4,w=450,$=w,D=ae(a),b=D.append("g");b.attr("transform","translate("+$/2+","+w/2+")");let{themeVariables:l}=P,[E]=re(l.pieOuterStrokeWidth);E??=2;let pe=g.legendPosition,L=g.textPosition,de=g.donutHole>0&&g.donutHole<=.9?g.donutHole:0,u=Math.min($,w)/2-W,ce=z().innerRadius(de*u).outerRadius(u),me=z().innerRadius(u*L).outerRadius(u*L),S=b.append("g");S.append("circle").attr("cx",0).attr("cy",0).attr("r",u+E/2).attr("class","pieOuterCircle");let y=h.getSections(),he=Oe(y),ge=[l.pie1,l.pie2,l.pie3,l.pie4,l.pie5,l.pie6,l.pie7,l.pie8,l.pie9,l.pie10,l.pie11,l.pie12],A=0;y.forEach(t=>{A+=t});let j=he.filter(t=>(t.data.value/A*100).toFixed(0)!=="0"),O=X(ge).domain([...y.keys()]);S.selectAll("mySlices").data(j).enter().append("path").attr("d",ce).attr("fill",t=>O(t.data.label)).attr("class",t=>{let r="pieCircle";return g.highlightSlice==="hover"?r+=" highlightedOnHover":g.highlightSlice===t.data.label&&(r+=" highlighted"),r}),S.selectAll("mySlices").data(j).enter().append("text").text(t=>(t.data.value/A*100).toFixed(0)+"%").attr("transform",t=>"translate("+me.centroid(t)+")").style("text-anchor","middle").attr("class","slice");let ue=b.append("text").text(h.getDiagramTitle()).attr("x",0).attr("y",-(w-50)/2).attr("class","pieTitleText"),v=[...y.entries()].map(([t,r])=>({label:t,value:r})),f=b.selectAll(".legend").data(v).enter().append("g").attr("class","legend");f.append("rect").attr("width",i).attr("height",i).style("fill",t=>O(t.label)).style("stroke",t=>O(t.label)),f.append("text").attr("x",i+n).attr("y",i-n).text(t=>h.getShowData()?`${t.label} [${t.value}]`:t.label);let x=Math.max(...f.selectAll("text").nodes().map(t=>t?.getBoundingClientRect().width??0)),C=w,M=$+W,s=i+n,R=v.length*s;switch(pe){case"center":f.attr("transform",(t,r)=>{let d=s*v.length/2,c=-x/2-(i+n),m=r*s-d;return"translate("+c+","+m+")"});break;case"top":C+=R,f.attr("transform",(t,r)=>{let d=u,c=-x/2-(i+n),m=r*s-d;return`translate(${c}, ${m})`}),S.attr("transform",()=>`translate(0, ${R+s})`);break;case"bottom":C+=R,f.attr("transform",(t,r)=>{let d=-u-s,c=-x/2-(i+n),m=r*s-d;return"translate("+c+","+m+")"});break;case"left":M+=i+n+x,f.attr("transform",(t,r)=>{let d=s*v.length/2,c=-u-(i+n),m=r*s-d;return"translate("+c+","+m+")"}),S.attr("transform",()=>`translate(${x+i+n}, 0)`);break;default:M+=i+n+x,f.attr("transform",(t,r)=>{let d=s*v.length/2,c=12*i,m=r*s-d;return"translate("+c+","+m+")"});break}let I=ue.node()?.getBoundingClientRect().width??0,fe=$/2-I/2,xe=$/2+I/2,N=Math.min(0,fe),V=Math.max(M,xe)-N;D.attr("viewBox",`${N} 0 ${V} ${C}`),q(D,C,V,g.useMaxWidth)},"draw"),Re={draw:Me},at={parser:ke,db:ne,renderer:Re,styles:Ae};export{at as diagram};
