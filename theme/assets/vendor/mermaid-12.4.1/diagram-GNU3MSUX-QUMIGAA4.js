import{a as z}from"./chunk-XSVQPOHZ.js";import{a as P}from"./chunk-IJJ2FZNT.js";import"./chunk-4IBXFFA6.js";import"./chunk-QRGLLPZO.js";import"./chunk-ET2RAQ4R.js";import"./chunk-UCJY5JMR.js";import"./chunk-CK6RJILO.js";import"./chunk-MSUEY7TA.js";import"./chunk-VWOPAL4G.js";import"./chunk-YD7R6IXS.js";import"./chunk-J4ZX324A.js";import"./chunk-NUNPFWN3.js";import"./chunk-AVPEYLTY.js";import"./chunk-PFPEAZAT.js";import"./chunk-X3EFGVT7.js";import"./chunk-W5TPYUNP.js";import"./chunk-CD4FJ7VQ.js";import"./chunk-YUAROJF4.js";import{a as R}from"./chunk-HT2L2OY2.js";import{p as y}from"./chunk-G73M3QAV.js";import"./chunk-EZASCH5I.js";import{$ as S,F as C,T as k,Y as T,Z as A,_ as O,aa as I,ba as E,ca as F,o as M,q as L}from"./chunk-QQO5OJ7Q.js";import{b}from"./chunk-VWOH7T3H.js";import{a as n}from"./chunk-3CUUWSNK.js";var x={showLegend:!0,ticks:5,max:null,min:0,graticule:"circle"},w=32,D={axes:[],curves:[],options:x},u=structuredClone(D),H=L.radar,U=n(()=>y({...H,...C().radar}),"getConfig"),B=n(()=>u.axes,"getAxes"),X=n(()=>u.curves,"getCurves"),Y=n(()=>u.options,"getOptions"),q=n(a=>{u.axes=a.map(t=>({name:t.name,label:t.label??t.name}))},"setAxes"),J=n(a=>{u.curves=a.map(t=>({name:t.name,label:t.label??t.name,entries:K(t.entries)}))},"setCurves"),K=n(a=>{if(a[0].axis==null)return a.map(e=>e.value);let t=B();if(t.length===0)throw new Error("Axes must be populated before curves for reference entries");return t.map(e=>{let r=a.find(i=>i.axis?.$refText===e.name);if(r===void 0)throw new Error("Missing entry for axis "+e.label);return r.value})},"computeCurveEntries"),N=n(a=>{let t=a.reduce((e,r)=>(e[r.name]=r,e),{});u.options={showLegend:t.showLegend?.value??x.showLegend,ticks:t.ticks?.value??x.ticks,max:t.max?.value??x.max,min:t.min?.value??x.min,graticule:t.graticule?.value??x.graticule},u.options.ticks>w&&(b.warn(`Radar diagram ticks (${u.options.ticks}) exceeds maximum allowed (${w}). Using ${w} instead.`),u.options.ticks=w)},"setOptions"),Q=n(()=>{T(),u=structuredClone(D)},"clear"),f={getAxes:B,getCurves:X,getOptions:Y,setAxes:q,setCurves:J,setOptions:N,getConfig:U,clear:Q,setAccTitle:A,getAccTitle:O,setDiagramTitle:E,getDiagramTitle:F,getAccDescription:I,setAccDescription:S},tt=n(a=>{z(a,f);let{axes:t,curves:e,options:r}=a;f.setAxes(t),f.setCurves(e),f.setOptions(r)},"populate"),et={parse:n(async a=>{let t=await P("radar",a);b.debug(t),tt(t)},"parse")},at=n((a,t,e,r)=>{let i=r.db,l=i.getAxes(),c=i.getCurves(),s=i.getOptions(),o=i.getConfig(),p=i.getDiagramTitle(),m=R(t),d=rt(m,o),g=s.max??Math.max(...c.map(v=>Math.max(...v.entries))),h=s.min,$=Math.min(o.width,o.height)/2;it(d,l,$,s.ticks,s.graticule),st(d,l,$,o),G(d,l,c,h,g,s.graticule,o),j(d,c,s.showLegend,o),d.append("text").attr("class","radarTitle").text(p).attr("x",0).attr("y",-o.height/2-o.marginTop)},"draw"),rt=n((a,t)=>{let e=t.width+t.marginLeft+t.marginRight,r=t.height+t.marginTop+t.marginBottom,i={x:t.marginLeft+t.width/2,y:t.marginTop+t.height/2};return k(a,r,e,t.useMaxWidth??!0),a.attr("viewBox",`0 0 ${e} ${r}`).attr("overflow","visible"),a.append("g").attr("transform",`translate(${i.x}, ${i.y})`)},"drawFrame"),it=n((a,t,e,r,i)=>{if(i==="circle")for(let l=0;l<r;l++){let c=e*(l+1)/r;a.append("circle").attr("r",c).attr("class","radarGraticule")}else if(i==="polygon"){let l=t.length;for(let c=0;c<r;c++){let s=e*(c+1)/r,o=t.map((p,m)=>{let d=2*m*Math.PI/l-Math.PI/2,g=s*Math.cos(d),h=s*Math.sin(d);return`${g},${h}`}).join(" ");a.append("polygon").attr("points",o).attr("class","radarGraticule")}}},"drawGraticule"),st=n((a,t,e,r)=>{let i=t.length;for(let l=0;l<i;l++){let c=t[l].label,s=2*l*Math.PI/i-Math.PI/2,o=Math.cos(s),p=Math.sin(s);a.append("line").attr("x1",0).attr("y1",0).attr("x2",e*r.axisScaleFactor*o).attr("y2",e*r.axisScaleFactor*p).attr("class","radarAxisLine");let m=o>.01?"start":o<-.01?"end":"middle",d=p>.01?"hanging":p<-.01?"auto":"central",g=4;a.append("text").text(c).attr("x",e*r.axisLabelFactor*o+g*o).attr("y",e*r.axisLabelFactor*p+g*p).attr("text-anchor",m).attr("dominant-baseline",d).attr("class","radarAxisLabel")}},"drawAxes");function G(a,t,e,r,i,l,c){let s=t.length,o=Math.min(c.width,c.height)/2;e.forEach((p,m)=>{if(p.entries.length!==s)return;let d=p.entries.map((g,h)=>{let $=2*Math.PI*h/s-Math.PI/2,v=V(g,r,i,o),_=v*Math.cos($),Z=v*Math.sin($);return{x:_,y:Z}});l==="circle"?a.append("path").attr("d",W(d,c.curveTension)).attr("class",`radarCurve-${m}`):l==="polygon"&&a.append("polygon").attr("points",d.map(g=>`${g.x},${g.y}`).join(" ")).attr("class",`radarCurve-${m}`)})}n(G,"drawCurves");function V(a,t,e,r){let i=Math.min(Math.max(a,t),e);return r*(i-t)/(e-t)}n(V,"relativeRadius");function W(a,t){let e=a.length,r=`M${a[0].x},${a[0].y}`;for(let i=0;i<e;i++){let l=a[(i-1+e)%e],c=a[i],s=a[(i+1)%e],o=a[(i+2)%e],p={x:c.x+(s.x-l.x)*t,y:c.y+(s.y-l.y)*t},m={x:s.x-(o.x-c.x)*t,y:s.y-(o.y-c.y)*t};r+=` C${p.x},${p.y} ${m.x},${m.y} ${s.x},${s.y}`}return`${r} Z`}n(W,"closedRoundCurve");function j(a,t,e,r){if(!e)return;let i=(r.width/2+r.marginRight)*3/4,l=-(r.height/2+r.marginTop)*3/4,c=20;t.forEach((s,o)=>{let p=a.append("g").attr("transform",`translate(${i}, ${l+o*c})`);p.append("rect").attr("width",12).attr("height",12).attr("class",`radarLegendBox-${o}`),p.append("text").attr("x",16).attr("y",0).attr("class","radarLegendText").text(s.label)})}n(j,"drawLegend");var ot={draw:at},nt=n((a,t)=>{let e="";for(let r=0;r<a.THEME_COLOR_LIMIT;r++){let i=a[`cScale${r}`];e+=`
		.radarCurve-${r} {
			color: ${i};
			fill: ${i};
			fill-opacity: ${t.curveOpacity};
			stroke: ${i};
			stroke-width: ${t.curveStrokeWidth};
		}
		.radarLegendBox-${r} {
			fill: ${i};
			fill-opacity: ${t.curveOpacity};
			stroke: ${i};
		}
		`}return e},"genIndexStyles"),lt=n(a=>{let t=M(),e=C(),r=y(t,e.themeVariables),i=y(r.radar,a);return{themeVariables:r,radarOptions:i}},"buildRadarStyleOptions"),ct=n(({radar:a}={})=>{let{themeVariables:t,radarOptions:e}=lt(a);return`
	.radarTitle {
		font-size: ${t.fontSize};
		color: ${t.titleColor};
		dominant-baseline: hanging;
		text-anchor: middle;
	}
	.radarAxisLine {
		stroke: ${e.axisColor};
		stroke-width: ${e.axisStrokeWidth};
	}
	.radarAxisLabel {
		font-size: ${e.axisLabelFontSize}px;
		color: ${e.axisColor};
	}
	.radarGraticule {
		fill: ${e.graticuleColor};
		fill-opacity: ${e.graticuleOpacity};
		stroke: ${e.graticuleColor};
		stroke-width: ${e.graticuleStrokeWidth};
	}
	.radarLegendText {
		text-anchor: start;
		font-size: ${e.legendFontSize}px;
		dominant-baseline: hanging;
	}
	${nt(t,e)}
	`},"styles"),Rt={parser:et,db:f,renderer:ot,styles:ct};export{Rt as diagram};
