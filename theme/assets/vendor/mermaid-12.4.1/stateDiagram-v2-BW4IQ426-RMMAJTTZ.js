import{h as Jt}from"./chunk-BLS3XLNU.js";import{a as $t}from"./chunk-DM7RZ2G5.js";import{a as Zt}from"./chunk-VRSUYWPC.js";import{a as Qt}from"./chunk-ALZ6PB4G.js";import{b as zt,c as qt}from"./chunk-BDHJIKP5.js";import"./chunk-AUDO3DRI.js";import"./chunk-CJZDMIVQ.js";import"./chunk-G4V6SDOZ.js";import"./chunk-GBRXLEYJ.js";import"./chunk-X7QCHFRX.js";import"./chunk-7PSIOLNN.js";import"./chunk-G3EH7EYN.js";import{b as Mt,c as Ut,d as Kt,e as Xt}from"./chunk-F3EEWZAB.js";import"./chunk-5QTQKXS2.js";import"./chunk-7E6QPWUX.js";import{g as Ht,q as Vt}from"./chunk-G73M3QAV.js";import"./chunk-EZASCH5I.js";import{$ as Yt,K as Rt,S as j,Y as Ft,Z as Bt,_ as Pt,aa as Gt,ba as Wt,ca as jt,da as A}from"./chunk-QQO5OJ7Q.js";import{b,h as gt}from"./chunk-VWOH7T3H.js";import{a as u}from"./chunk-3CUUWSNK.js";var vt=function(){var t=u(function(F,a,r,g){for(r=r||{},g=F.length;g--;r[F[g]]=a);return r},"o"),e=[1,2],o=[1,3],s=[1,4],h=[2,4],l=[1,9],p=[1,11],m=[1,16],n=[1,17],f=[1,18],k=[1,19],E=[1,33],$=[1,20],G=[1,21],O=[1,22],d=[1,23],w=[1,24],_=[1,26],N=[1,27],D=[1,28],R=[1,29],W=[1,30],X=[1,31],rt=[1,32],at=[1,35],ot=[1,36],nt=[1,37],lt=[1,38],H=[1,34],y=[1,4,5,16,17,19,21,22,24,25,26,27,28,29,33,35,37,38,41,45,48,51,52,53,54,57],ct=[1,4,5,14,15,16,17,19,21,22,24,25,26,27,28,29,33,35,37,38,39,40,41,45,48,51,52,53,54,57],At=[4,5,16,17,19,21,22,24,25,26,27,28,29,33,35,37,38,41,45,48,51,52,53,54,57],kt={trace:u(function(){},"trace"),yy:{},symbols_:{error:2,start:3,SPACE:4,NL:5,SD:6,document:7,line:8,statement:9,classDefStatement:10,styleStatement:11,cssClassStatement:12,idStatement:13,DESCR:14,"-->":15,HIDE_EMPTY:16,scale:17,WIDTH:18,COMPOSIT_STATE:19,STRUCT_START:20,STRUCT_STOP:21,STATE_DESCR:22,AS:23,ID:24,FORK:25,JOIN:26,CHOICE:27,CONCURRENT:28,note:29,notePosition:30,NOTE_TEXT:31,direction:32,acc_title:33,acc_title_value:34,acc_descr:35,acc_descr_value:36,acc_descr_multiline_value:37,CLICK:38,STRING:39,HREF:40,classDef:41,CLASSDEF_ID:42,CLASSDEF_STYLEOPTS:43,DEFAULT:44,style:45,STYLE_IDS:46,STYLEDEF_STYLEOPTS:47,class:48,CLASSENTITY_IDS:49,STYLECLASS:50,direction_tb:51,direction_bt:52,direction_rl:53,direction_lr:54,eol:55,";":56,EDGE_STATE:57,STYLE_SEPARATOR:58,left_of:59,right_of:60,$accept:0,$end:1},terminals_:{2:"error",4:"SPACE",5:"NL",6:"SD",14:"DESCR",15:"-->",16:"HIDE_EMPTY",17:"scale",18:"WIDTH",19:"COMPOSIT_STATE",20:"STRUCT_START",21:"STRUCT_STOP",22:"STATE_DESCR",23:"AS",24:"ID",25:"FORK",26:"JOIN",27:"CHOICE",28:"CONCURRENT",29:"note",31:"NOTE_TEXT",33:"acc_title",34:"acc_title_value",35:"acc_descr",36:"acc_descr_value",37:"acc_descr_multiline_value",38:"CLICK",39:"STRING",40:"HREF",41:"classDef",42:"CLASSDEF_ID",43:"CLASSDEF_STYLEOPTS",44:"DEFAULT",45:"style",46:"STYLE_IDS",47:"STYLEDEF_STYLEOPTS",48:"class",49:"CLASSENTITY_IDS",50:"STYLECLASS",51:"direction_tb",52:"direction_bt",53:"direction_rl",54:"direction_lr",56:";",57:"EDGE_STATE",58:"STYLE_SEPARATOR",59:"left_of",60:"right_of"},productions_:[0,[3,2],[3,2],[3,2],[7,0],[7,2],[8,2],[8,1],[8,1],[9,1],[9,1],[9,1],[9,1],[9,2],[9,3],[9,4],[9,1],[9,2],[9,1],[9,4],[9,3],[9,6],[9,1],[9,1],[9,1],[9,1],[9,4],[9,4],[9,1],[9,2],[9,2],[9,1],[9,5],[9,5],[10,3],[10,3],[11,3],[12,3],[32,1],[32,1],[32,1],[32,1],[55,1],[55,1],[13,1],[13,1],[13,3],[13,3],[30,1],[30,1]],performAction:u(function(F,a,r,g,S,i,x){var c=i.length-1;switch(S){case 3:return g.setRootDoc(i[c]),i[c];case 4:this.$=[];break;case 5:i[c]!="nl"&&(i[c-1].push(i[c]),this.$=i[c-1]);break;case 6:case 7:this.$=i[c];break;case 8:this.$="nl";break;case 12:this.$=i[c];break;case 13:let dt=i[c-1];dt.description=g.trimColon(i[c]),this.$=dt;break;case 14:this.$={stmt:"relation",state1:i[c-2],state2:i[c]};break;case 15:let ut=g.trimColon(i[c]);this.$={stmt:"relation",state1:i[c-3],state2:i[c-1],description:ut};break;case 19:this.$={stmt:"state",id:i[c-3],type:"default",description:"",doc:i[c-1]};break;case 20:var B=i[c],P=i[c-2].trim();if(i[c].match(":")){var J=i[c].split(":");B=J[0],P=[P,J[1]]}this.$={stmt:"state",id:B,type:"default",description:P};break;case 21:this.$={stmt:"state",id:i[c-3],type:"default",description:i[c-5],doc:i[c-1]};break;case 22:this.$={stmt:"state",id:i[c],type:"fork"};break;case 23:this.$={stmt:"state",id:i[c],type:"join"};break;case 24:this.$={stmt:"state",id:i[c],type:"choice"};break;case 25:this.$={stmt:"state",id:g.getDividerId(),type:"divider"};break;case 26:this.$={stmt:"state",id:i[c-1].trim(),note:{position:i[c-2].trim(),text:i[c].trim()}};break;case 29:this.$=i[c].trim(),g.setAccTitle(this.$);break;case 30:case 31:this.$=i[c].trim(),g.setAccDescription(this.$);break;case 32:this.$={stmt:"click",id:i[c-3],url:i[c-2],tooltip:i[c-1]};break;case 33:this.$={stmt:"click",id:i[c-3],url:i[c-1],tooltip:""};break;case 34:case 35:this.$={stmt:"classDef",id:i[c-1].trim(),classes:i[c].trim()};break;case 36:this.$={stmt:"style",id:i[c-1].trim(),styleClass:i[c].trim()};break;case 37:this.$={stmt:"applyClass",id:i[c-1].trim(),styleClass:i[c].trim()};break;case 38:g.setDirection("TB"),this.$={stmt:"dir",value:"TB"};break;case 39:g.setDirection("BT"),this.$={stmt:"dir",value:"BT"};break;case 40:g.setDirection("RL"),this.$={stmt:"dir",value:"RL"};break;case 41:g.setDirection("LR"),this.$={stmt:"dir",value:"LR"};break;case 44:case 45:this.$={stmt:"state",id:i[c].trim(),type:"default",description:""};break;case 46:this.$={stmt:"state",id:i[c-2].trim(),classes:[i[c].trim()],type:"default",description:""};break;case 47:this.$={stmt:"state",id:i[c-2].trim(),classes:[i[c].trim()],type:"default",description:""};break}},"anonymous"),table:[{3:1,4:e,5:o,6:s},{1:[3]},{3:5,4:e,5:o,6:s},{3:6,4:e,5:o,6:s},t([1,4,5,16,17,19,22,24,25,26,27,28,29,33,35,37,38,41,45,48,51,52,53,54,57],h,{7:7}),{1:[2,1]},{1:[2,2]},{1:[2,3],4:l,5:p,8:8,9:10,10:12,11:13,12:14,13:15,16:m,17:n,19:f,22:k,24:E,25:$,26:G,27:O,28:d,29:w,32:25,33:_,35:N,37:D,38:R,41:W,45:X,48:rt,51:at,52:ot,53:nt,54:lt,57:H},t(y,[2,5]),{9:39,10:12,11:13,12:14,13:15,16:m,17:n,19:f,22:k,24:E,25:$,26:G,27:O,28:d,29:w,32:25,33:_,35:N,37:D,38:R,41:W,45:X,48:rt,51:at,52:ot,53:nt,54:lt,57:H},t(y,[2,7]),t(y,[2,8]),t(y,[2,9]),t(y,[2,10]),t(y,[2,11]),t(y,[2,12],{14:[1,40],15:[1,41]}),t(y,[2,16]),{18:[1,42]},t(y,[2,18],{20:[1,43]}),{23:[1,44]},t(y,[2,22]),t(y,[2,23]),t(y,[2,24]),t(y,[2,25]),{30:45,31:[1,46],59:[1,47],60:[1,48]},t(y,[2,28]),{34:[1,49]},{36:[1,50]},t(y,[2,31]),{13:51,24:E,57:H},{42:[1,52],44:[1,53]},{46:[1,54]},{49:[1,55]},t(ct,[2,44],{58:[1,56]}),t(ct,[2,45],{58:[1,57]}),t(y,[2,38]),t(y,[2,39]),t(y,[2,40]),t(y,[2,41]),t(y,[2,6]),t(y,[2,13]),{13:58,24:E,57:H},t(y,[2,17]),t(At,h,{7:59}),{24:[1,60]},{24:[1,61]},{23:[1,62]},{24:[2,48]},{24:[2,49]},t(y,[2,29]),t(y,[2,30]),{39:[1,63],40:[1,64]},{43:[1,65]},{43:[1,66]},{47:[1,67]},{50:[1,68]},{24:[1,69]},{24:[1,70]},t(y,[2,14],{14:[1,71]}),{4:l,5:p,8:8,9:10,10:12,11:13,12:14,13:15,16:m,17:n,19:f,21:[1,72],22:k,24:E,25:$,26:G,27:O,28:d,29:w,32:25,33:_,35:N,37:D,38:R,41:W,45:X,48:rt,51:at,52:ot,53:nt,54:lt,57:H},t(y,[2,20],{20:[1,73]}),{31:[1,74]},{24:[1,75]},{39:[1,76]},{39:[1,77]},t(y,[2,34]),t(y,[2,35]),t(y,[2,36]),t(y,[2,37]),t(ct,[2,46]),t(ct,[2,47]),t(y,[2,15]),t(y,[2,19]),t(At,h,{7:78}),t(y,[2,26]),t(y,[2,27]),{5:[1,79]},{5:[1,80]},{4:l,5:p,8:8,9:10,10:12,11:13,12:14,13:15,16:m,17:n,19:f,21:[1,81],22:k,24:E,25:$,26:G,27:O,28:d,29:w,32:25,33:_,35:N,37:D,38:R,41:W,45:X,48:rt,51:at,52:ot,53:nt,54:lt,57:H},t(y,[2,32]),t(y,[2,33]),t(y,[2,21])],defaultActions:{5:[2,1],6:[2,2],47:[2,48],48:[2,49]},parseError:u(function(F,a){if(a.recoverable)this.trace(F);else{var r=new Error(F);throw r.hash=a,r}},"parseError"),parse:u(function(F){var a=this,r=[0],g=[],S=[null],i=[],x=this.table,c="",B=0,P=0,J=0,dt=2,ut=1,Se=i.slice.call(arguments,1),T=Object.create(this.lexer),U={yy:{}};for(var bt in this.yy)Object.prototype.hasOwnProperty.call(this.yy,bt)&&(U.yy[bt]=this.yy[bt]);T.setInput(F,U.yy),U.yy.lexer=T,U.yy.parser=this,typeof T.yylloc>"u"&&(T.yylloc={});var _t=T.yylloc;i.push(_t);var ke=T.options&&T.options.ranges;typeof U.yy.parseError=="function"?this.parseError=U.yy.parseError:this.parseError=Object.getPrototypeOf(this).parseError;function be(L){r.length=r.length-2*L,S.length=S.length-L,i.length=i.length-L}u(be,"popStack");function Ot(){var L;return L=g.pop()||T.lex()||ut,typeof L!="number"&&(L instanceof Array&&(g=L,L=g.pop()),L=a.symbols_[L]||L),L}u(Ot,"lex");for(var C,Tt,K,I,Je,Et,V={},pt,Y,Nt,yt;;){if(K=r[r.length-1],this.defaultActions[K]?I=this.defaultActions[K]:((C===null||typeof C>"u")&&(C=Ot()),I=x[K]&&x[K][C]),typeof I>"u"||!I.length||!I[0]){var Dt="";yt=[];for(pt in x[K])this.terminals_[pt]&&pt>dt&&yt.push("'"+this.terminals_[pt]+"'");T.showPosition?Dt="Parse error on line "+(B+1)+`:
`+T.showPosition()+`
Expecting `+yt.join(", ")+", got '"+(this.terminals_[C]||C)+"'":Dt="Parse error on line "+(B+1)+": Unexpected "+(C==ut?"end of input":"'"+(this.terminals_[C]||C)+"'"),this.parseError(Dt,{text:T.match,token:this.terminals_[C]||C,line:T.yylineno,loc:_t,expected:yt})}if(I[0]instanceof Array&&I.length>1)throw new Error("Parse Error: multiple actions possible at state: "+K+", token: "+C);switch(I[0]){case 1:r.push(C),S.push(T.yytext),i.push(T.yylloc),r.push(I[1]),C=null,Tt?(C=Tt,Tt=null):(P=T.yyleng,c=T.yytext,B=T.yylineno,_t=T.yylloc,J>0&&J--);break;case 2:if(Y=this.productions_[I[1]][1],V.$=S[S.length-Y],V._$={first_line:i[i.length-(Y||1)].first_line,last_line:i[i.length-1].last_line,first_column:i[i.length-(Y||1)].first_column,last_column:i[i.length-1].last_column},ke&&(V._$.range=[i[i.length-(Y||1)].range[0],i[i.length-1].range[1]]),Et=this.performAction.apply(V,[c,P,B,U.yy,I[1],S,i].concat(Se)),typeof Et<"u")return Et;Y&&(r=r.slice(0,-1*Y*2),S=S.slice(0,-1*Y),i=i.slice(0,-1*Y)),r.push(this.productions_[I[1]][0]),S.push(V.$),i.push(V._$),Nt=x[r[r.length-2]][r[r.length-1]],r.push(Nt);break;case 3:return!0}}return!0},"parse")},fe=function(){var F={EOF:1,parseError:u(function(a,r){if(this.yy.parser)this.yy.parser.parseError(a,r);else throw new Error(a)},"parseError"),setInput:u(function(a,r){return this.yy=r||this.yy||{},this._input=a,this._more=this._backtrack=this.done=!1,this.yylineno=this.yyleng=0,this.yytext=this.matched=this.match="",this.conditionStack=["INITIAL"],this.yylloc={first_line:1,first_column:0,last_line:1,last_column:0},this.options.ranges&&(this.yylloc.range=[0,0]),this.offset=0,this},"setInput"),input:u(function(){var a=this._input[0];this.yytext+=a,this.yyleng++,this.offset++,this.match+=a,this.matched+=a;var r=a.match(/(?:\r\n?|\n).*/g);return r?(this.yylineno++,this.yylloc.last_line++):this.yylloc.last_column++,this.options.ranges&&this.yylloc.range[1]++,this._input=this._input.slice(1),a},"input"),unput:u(function(a){var r=a.length,g=a.split(/(?:\r\n?|\n)/g);this._input=a+this._input,this.yytext=this.yytext.substr(0,this.yytext.length-r),this.offset-=r;var S=this.match.split(/(?:\r\n?|\n)/g);this.match=this.match.substr(0,this.match.length-1),this.matched=this.matched.substr(0,this.matched.length-1),g.length-1&&(this.yylineno-=g.length-1);var i=this.yylloc.range;return this.yylloc={first_line:this.yylloc.first_line,last_line:this.yylineno+1,first_column:this.yylloc.first_column,last_column:g?(g.length===S.length?this.yylloc.first_column:0)+S[S.length-g.length].length-g[0].length:this.yylloc.first_column-r},this.options.ranges&&(this.yylloc.range=[i[0],i[0]+this.yyleng-r]),this.yyleng=this.yytext.length,this},"unput"),more:u(function(){return this._more=!0,this},"more"),reject:u(function(){if(this.options.backtrack_lexer)this._backtrack=!0;else return this.parseError("Lexical error on line "+(this.yylineno+1)+`. You can only invoke reject() in the lexer when the lexer is of the backtracking persuasion (options.backtrack_lexer = true).
`+this.showPosition(),{text:"",token:null,line:this.yylineno});return this},"reject"),less:u(function(a){this.unput(this.match.slice(a))},"less"),pastInput:u(function(){var a=this.matched.substr(0,this.matched.length-this.match.length);return(a.length>20?"...":"")+a.substr(-20).replace(/\n/g,"")},"pastInput"),upcomingInput:u(function(){var a=this.match;return a.length<20&&(a+=this._input.substr(0,20-a.length)),(a.substr(0,20)+(a.length>20?"...":"")).replace(/\n/g,"")},"upcomingInput"),showPosition:u(function(){var a=this.pastInput(),r=new Array(a.length+1).join("-");return a+this.upcomingInput()+`
`+r+"^"},"showPosition"),test_match:u(function(a,r){var g,S,i;if(this.options.backtrack_lexer&&(i={yylineno:this.yylineno,yylloc:{first_line:this.yylloc.first_line,last_line:this.last_line,first_column:this.yylloc.first_column,last_column:this.yylloc.last_column},yytext:this.yytext,match:this.match,matches:this.matches,matched:this.matched,yyleng:this.yyleng,offset:this.offset,_more:this._more,_input:this._input,yy:this.yy,conditionStack:this.conditionStack.slice(0),done:this.done},this.options.ranges&&(i.yylloc.range=this.yylloc.range.slice(0))),S=a[0].match(/(?:\r\n?|\n).*/g),S&&(this.yylineno+=S.length),this.yylloc={first_line:this.yylloc.last_line,last_line:this.yylineno+1,first_column:this.yylloc.last_column,last_column:S?S[S.length-1].length-S[S.length-1].match(/\r?\n?/)[0].length:this.yylloc.last_column+a[0].length},this.yytext+=a[0],this.match+=a[0],this.matches=a,this.yyleng=this.yytext.length,this.options.ranges&&(this.yylloc.range=[this.offset,this.offset+=this.yyleng]),this._more=!1,this._backtrack=!1,this._input=this._input.slice(a[0].length),this.matched+=a[0],g=this.performAction.call(this,this.yy,this,r,this.conditionStack[this.conditionStack.length-1]),this.done&&this._input&&(this.done=!1),g)return g;if(this._backtrack){for(var x in i)this[x]=i[x];return!1}return!1},"test_match"),next:u(function(){if(this.done)return this.EOF;this._input||(this.done=!0);var a,r,g,S;this._more||(this.yytext="",this.match="");for(var i=this._currentRules(),x=0;x<i.length;x++)if(g=this._input.match(this.rules[i[x]]),g&&(!r||g[0].length>r[0].length)){if(r=g,S=x,this.options.backtrack_lexer){if(a=this.test_match(g,i[x]),a!==!1)return a;if(this._backtrack){r=!1;continue}else return!1}else if(!this.options.flex)break}return r?(a=this.test_match(r,i[S]),a!==!1?a:!1):this._input===""?this.EOF:this.parseError("Lexical error on line "+(this.yylineno+1)+`. Unrecognized text.
`+this.showPosition(),{text:"",token:null,line:this.yylineno})},"next"),lex:u(function(){var a=this.next();return a||this.lex()},"lex"),begin:u(function(a){this.conditionStack.push(a)},"begin"),popState:u(function(){var a=this.conditionStack.length-1;return a>0?this.conditionStack.pop():this.conditionStack[0]},"popState"),_currentRules:u(function(){return this.conditionStack.length&&this.conditionStack[this.conditionStack.length-1]?this.conditions[this.conditionStack[this.conditionStack.length-1]].rules:this.conditions.INITIAL.rules},"_currentRules"),topState:u(function(a){return a=this.conditionStack.length-1-Math.abs(a||0),a>=0?this.conditionStack[a]:"INITIAL"},"topState"),pushState:u(function(a){this.begin(a)},"pushState"),stateStackSize:u(function(){return this.conditionStack.length},"stateStackSize"),options:{"case-insensitive":!0},performAction:u(function(a,r,g,S){function i(){let c=r.yytext.indexOf("%%");if(c===0)return!1;if(c>0){let B=r.yytext.slice(0,c),P=r.yytext.slice(c);P&&a.lexer.unput(P),r.yytext=B}return!0}u(i,"processId");var x=S;switch(g){case 0:return 38;case 1:return 40;case 2:return 39;case 3:return 44;case 4:return 51;case 5:return 52;case 6:return 53;case 7:return 54;case 8:return 5;case 9:break;case 10:break;case 11:break;case 12:break;case 13:return this.pushState("SCALE"),17;case 14:return 18;case 15:this.popState();break;case 16:return this.begin("acc_title"),33;case 17:return this.popState(),"acc_title_value";case 18:return this.begin("acc_descr"),35;case 19:return this.popState(),"acc_descr_value";case 20:this.begin("acc_descr_multiline");break;case 21:this.popState();break;case 22:return"acc_descr_multiline_value";case 23:return this.pushState("CLASSDEF"),41;case 24:return this.popState(),this.pushState("CLASSDEFID"),"DEFAULT_CLASSDEF_ID";case 25:return this.popState(),this.pushState("CLASSDEFID"),42;case 26:return this.popState(),43;case 27:return this.pushState("CLASS"),48;case 28:return this.popState(),this.pushState("CLASS_STYLE"),49;case 29:return this.popState(),50;case 30:return this.pushState("STYLE"),45;case 31:return this.popState(),this.pushState("STYLEDEF_STYLES"),46;case 32:return this.popState(),47;case 33:return this.pushState("SCALE"),17;case 34:return 18;case 35:this.popState();break;case 36:this.pushState("STATE");break;case 37:return this.popState(),r.yytext=r.yytext.slice(0,-8).trim(),25;case 38:return this.popState(),r.yytext=r.yytext.slice(0,-8).trim(),26;case 39:return this.popState(),r.yytext=r.yytext.slice(0,-10).trim(),27;case 40:return this.popState(),r.yytext=r.yytext.slice(0,-8).trim(),25;case 41:return this.popState(),r.yytext=r.yytext.slice(0,-8).trim(),26;case 42:return this.popState(),r.yytext=r.yytext.slice(0,-10).trim(),27;case 43:return 51;case 44:return 52;case 45:return 53;case 46:return 54;case 47:this.pushState("STATE_STRING");break;case 48:return this.pushState("STATE_ID"),"AS";case 49:return i()?(this.popState(),"ID"):void 0;case 50:this.popState();break;case 51:return"STATE_DESCR";case 52:throw new Error('Error: State name must be a single word. Found: "'+r.yytext.trim()+'"');case 53:return 19;case 54:this.popState();break;case 55:return this.popState(),this.pushState("struct"),20;case 56:return this.popState(),21;case 57:break;case 58:return this.begin("NOTE"),29;case 59:return this.popState(),this.pushState("NOTE_ID"),59;case 60:return this.popState(),this.pushState("NOTE_ID"),60;case 61:this.popState(),this.pushState("FLOATING_NOTE");break;case 62:return this.popState(),this.pushState("FLOATING_NOTE_ID"),"AS";case 63:break;case 64:return"NOTE_TEXT";case 65:return i()?(this.popState(),"ID"):void 0;case 66:return i()?(this.popState(),this.pushState("NOTE_TEXT"),24):void 0;case 67:return this.popState(),r.yytext=r.yytext.substr(2).trim(),31;case 68:return this.popState(),r.yytext=r.yytext.slice(0,-8).trim(),31;case 69:return 6;case 70:return 6;case 71:return 16;case 72:return 57;case 73:return i()?24:void 0;case 74:return r.yytext=r.yytext.trim(),14;case 75:return 15;case 76:return 28;case 77:return 58;case 78:return 5;case 79:return"INVALID"}},"anonymous"),rules:[/^(?:click\b)/i,/^(?:href\b)/i,/^(?:"[^"]*")/i,/^(?:default\b)/i,/^(?:.*direction\s+TB[^\n]*)/i,/^(?:.*direction\s+BT[^\n]*)/i,/^(?:.*direction\s+RL[^\n]*)/i,/^(?:.*direction\s+LR[^\n]*)/i,/^(?:[\n]+)/i,/^(?:[\s]+)/i,/^(?:((?!\n)\s)+)/i,/^(?:#[^\n]*)/i,/^(?:%%(?!\{)[^\n]*)/i,/^(?:scale\s+)/i,/^(?:\d+)/i,/^(?:\s+width\b)/i,/^(?:accTitle\s*:\s*)/i,/^(?:(?!\n||)*[^\n]*)/i,/^(?:accDescr\s*:\s*)/i,/^(?:(?!\n||)*[^\n]*)/i,/^(?:accDescr\s*\{\s*)/i,/^(?:[\}])/i,/^(?:[^\}]*)/i,/^(?:classDef\s+)/i,/^(?:DEFAULT\s+)/i,/^(?:\w+\s+)/i,/^(?:[^\n]*)/i,/^(?:class\s+)/i,/^(?:(\w+)+((,\s*\w+)*))/i,/^(?:[^\n]*)/i,/^(?:style\s+)/i,/^(?:[\w,]+\s+)/i,/^(?:[^\n]*)/i,/^(?:scale\s+)/i,/^(?:\d+)/i,/^(?:\s+width\b)/i,/^(?:state\s+)/i,/^(?:.*<<fork>>)/i,/^(?:.*<<join>>)/i,/^(?:.*<<choice>>)/i,/^(?:.*\[\[fork\]\])/i,/^(?:.*\[\[join\]\])/i,/^(?:.*\[\[choice\]\])/i,/^(?:.*direction\s+TB[^\n]*)/i,/^(?:.*direction\s+BT[^\n]*)/i,/^(?:.*direction\s+RL[^\n]*)/i,/^(?:.*direction\s+LR[^\n]*)/i,/^(?:["])/i,/^(?:\s*as\s+)/i,/^(?:[^\n\{]*)/i,/^(?:["])/i,/^(?:[^"]*)/i,/^(?:\w+\s+\w+.*?\{)/i,/^(?:[^\n\s\{]+)/i,/^(?:\n)/i,/^(?:\{)/i,/^(?:\})/i,/^(?:[\n])/i,/^(?:note\s+)/i,/^(?:left of\b)/i,/^(?:right of\b)/i,/^(?:")/i,/^(?:\s*as\s*)/i,/^(?:["])/i,/^(?:[^"]*)/i,/^(?:[^\n]*)/i,/^(?:\s*[^:\n\s\-]+)/i,/^(?:\s*:[^:\n;]+)/i,/^(?:[\s\S]*?\n\s*end note\b)/i,/^(?:stateDiagram\s+)/i,/^(?:stateDiagram-v2\s+)/i,/^(?:hide empty description\b)/i,/^(?:\[\*\])/i,/^(?:[^:\n\s\-\{]+)/i,/^(?:\s*:(?:[^:\n;]|:[^:\n;])+)/i,/^(?:-->)/i,/^(?:--)/i,/^(?::::)/i,/^(?:$)/i,/^(?:.)/i],conditions:{LINE:{rules:[10,11,12],inclusive:!1},struct:{rules:[10,11,12,23,27,30,36,43,44,45,46,56,57,58,72,73,74,75,76,77],inclusive:!1},FLOATING_NOTE_ID:{rules:[65],inclusive:!1},FLOATING_NOTE:{rules:[62,63,64],inclusive:!1},NOTE_TEXT:{rules:[67,68],inclusive:!1},NOTE_ID:{rules:[66],inclusive:!1},NOTE:{rules:[59,60,61],inclusive:!1},STYLEDEF_STYLEOPTS:{rules:[],inclusive:!1},STYLEDEF_STYLES:{rules:[32],inclusive:!1},STYLE_IDS:{rules:[],inclusive:!1},STYLE:{rules:[31],inclusive:!1},CLASS_STYLE:{rules:[29],inclusive:!1},CLASS:{rules:[28],inclusive:!1},CLASSDEFID:{rules:[26],inclusive:!1},CLASSDEF:{rules:[24,25],inclusive:!1},acc_descr_multiline:{rules:[21,22],inclusive:!1},acc_descr:{rules:[19],inclusive:!1},acc_title:{rules:[17],inclusive:!1},SCALE:{rules:[14,15,34,35],inclusive:!1},ALIAS:{rules:[],inclusive:!1},STATE_ID:{rules:[49],inclusive:!1},STATE_STRING:{rules:[50,51],inclusive:!1},FORK_STATE:{rules:[],inclusive:!1},STATE:{rules:[10,11,12,37,38,39,40,41,42,47,48,52,53,54,55],inclusive:!1},ID:{rules:[10,11,12],inclusive:!1},INITIAL:{rules:[0,1,2,3,4,5,6,7,8,9,11,12,13,16,18,20,23,27,30,33,36,55,58,69,70,71,72,73,74,75,77,78,79],inclusive:!0}}};return F}();kt.lexer=fe;function ht(){this.yy={}}return u(ht,"Parser"),ht.prototype=kt,kt.Parser=ht,new ht}();vt.parser=vt;var _e=vt,q="state",z="root",wt="relation",Te="classDef",Ee="style",De="applyClass",et="default",ae="divider",oe="fill:none",ne="fill: #333",le="markdown",ce="normal",xt="rect",Ct="rectWithTitle",$e="stateStart",xe="stateEnd",Lt="divider",te="roundedWithTitle",Ce="note",ve="noteGroup",it="statediagram",we="state",Le=`${it}-${we}`,he="transition",Ie="note",Ae="note-edge",Oe=`${he} ${Ae}`,Ne=`${it}-${Ie}`,Re="cluster",Fe=`${it}-${Re}`,Be="cluster-alt",Pe=`${it}-${Be}`,de="parent",ue="note",Ye="state",It="----",Ge=`${It}${ue}`,ee=`${It}${de}`,ft=new Map,st=new Map,M=0,pe=0,Z=new Map,We=u((t,e,o,s)=>{if(t===Lt&&o?.id!==void 0&&Z.has(o.id)){let p=Z.get(o.id);return Z.set(e,p),p}let h=pe++,l=s?void 0:h;return Z.set(e,l),l},"colorSlotFor");function St(t="",e=0,o="",s=It){let h=o!==null&&o.length>0?`${s}${o}`:"";return`${Ye}-${t}${h}-${e}`}u(St,"stateDomId");var je=u((t,e,o,s,h,l,p,m)=>{b.trace("items",e),e.forEach(n=>{switch(n.stmt){case q:tt(t,n,o,s,h,l,p,m);break;case et:tt(t,n,o,s,h,l,p,m);break;case wt:{tt(t,n.state1,o,s,h,l,p,m),tt(t,n.state2,o,s,h,l,p,m);let f=p==="neo",k={id:"edge"+M,start:n.state1.id,end:n.state2.id,arrowhead:"normal",arrowTypeEnd:f?"arrow_barb_neo":"arrow_barb",style:oe,labelStyle:"",label:j.sanitizeText(n.description??"",A()),arrowheadStyle:ne,labelpos:"c",labelType:le,thickness:ce,classes:he,look:p};h.push(k),M++}break}})},"setupDoc"),se=u((t,e="TB")=>{let o=e;if(t.doc)for(let s of t.doc)s.stmt==="dir"&&(o=s.value);return o},"getDir");function Q(t,e,o){if(!e.id||e.id==="</join></fork>"||e.id==="</choice>")return;e.cssClasses&&(Array.isArray(e.cssCompiledStyles)||(e.cssCompiledStyles=[]),e.cssClasses.split(" ").forEach(h=>{let l=o.get(h);l&&(e.cssCompiledStyles=[...e.cssCompiledStyles??[],...l.styles])}));let s=st.get(e.id);s?Object.assign(s,e):(st.set(e.id,e),t.push(e))}u(Q,"insertOrUpdateNode");function ye(t){return t?.classes?.join(" ")??""}u(ye,"getClassesFromDbInfo");function ge(t){return t?.styles??[]}u(ge,"getStylesFromDbInfo");var tt=u((t,e,o,s,h,l,p,m)=>{let n=e.id,f=o.get(n),k=ye(f),E=ge(f),$=A(),G=k.trim()!==""||E.length>0;if(b.info("dataFetcher parsedItem",e,f,E),n!=="root"){let O=xt;e.start===!0?O=$e:e.start===!1&&(O=xe),e.type!==et&&(O=e.type),ft.get(n)||ft.set(n,{id:n,shape:O,description:j.sanitizeText(n,$),cssClasses:`${k} ${Le}`,cssStyles:E});let d=ft.get(n);e.description&&(Array.isArray(d.description)?(d.shape=Ct,d.description.push(e.description)):d.description?.length&&d.description.length>0?(d.shape=Ct,d.description===n?d.description=[e.description]:d.description=[d.description,e.description]):(d.shape=xt,d.description=e.description),d.description=j.sanitizeTextOrArray(d.description,$)),d.description?.length===1&&d.shape===Ct&&(d.type==="group"?d.shape=te:d.shape=xt),!d.type&&e.doc&&(b.info("Setting cluster for XCX",n,se(e)),d.type="group",d.isGroup=!0,d.dir=se(e),d.shape=e.type===ae?Lt:te,d.colorIndex=We(d.shape,n,t,G),d.cssClasses=`${d.cssClasses} ${Fe} ${l?Pe:""}`);let w={labelStyle:"",shape:d.shape,label:d.description,cssClasses:d.cssClasses,cssCompiledStyles:[],cssStyles:d.cssStyles,id:n,dir:d.dir,domId:St(n,M),type:d.type,isGroup:d.type==="group",colorIndex:d.colorIndex,padding:8,rx:10,ry:10,look:p,labelType:"markdown"};if(w.shape===Lt&&(w.label=""),t&&t.id!=="root"&&!$t(n,t.id,_=>st.get(_)?.parentId)&&(b.trace("Setting node ",n," to be child of its parent ",t.id),w.parentId=t.id),w.centerLabel=!0,e.note){let _={labelStyle:"",shape:Ce,label:e.note.text,labelType:"markdown",cssClasses:Ne,cssStyles:[],cssCompiledStyles:[],id:n+Ge+"-"+M,domId:St(n,M,ue),type:"node",isGroup:!1,padding:$.flowchart?.padding,look:p,position:e.note.position},N=n+ee,D={labelStyle:"",shape:ve,label:e.note.text,cssClasses:d.cssClasses,cssStyles:[],id:n+ee,domId:St(n,M,de),type:"group",isGroup:!0,padding:16,look:p,position:e.note.position};M++,D.id=N,Q(s,D,m),$t(_.id,N,X=>st.get(X)?.parentId)||(_.parentId=N),Q(s,_,m),Q(s,w,m);let R=n,W=_.id;e.note.position==="left of"&&(R=_.id,W=n),h.push({id:R+"-"+W,start:R,end:W,arrowhead:"none",arrowTypeEnd:"",style:oe,labelStyle:"",classes:Oe,pattern:"dashed",arrowheadStyle:ne,labelpos:"c",labelType:le,thickness:ce,look:p})}else Q(s,w,m)}e.doc&&(b.trace("Adding nodes children "),je(e,e.doc,o,s,h,!l,p,m))},"dataFetcher"),Me=u(()=>{ft.clear(),st.clear(),M=0,pe=0,Z.clear()},"reset"),me=u((t,e="TB")=>{if(!t.doc)return e;let o=e;for(let s of t.doc)s.stmt==="dir"&&(o=s.value);return o},"getDir"),Ue=u(function(t,e){return e.db.getClasses()},"getClasses"),Ke=u(async function(t,e,o,s){b.info("REF0:"),b.info("Drawing state diagram (v2)",e);let{securityLevel:h,state:l,layout:p}=A();s.db.extract(s.db.getRootDocV2());let m=s.db.getData(),n=Zt(e,h);m.type=s.type,m.layoutAlgorithm=qt(p),m.nodeSpacing=l?.nodeSpacing||50,m.rankSpacing=l?.rankSpacing||50,A().look==="neo"?m.markers=["barbNeo"]:m.markers=["barb"],m.diagramId=e,await zt(m,n);let f=8;try{(typeof s.db.getLinks=="function"?s.db.getLinks():new Map).forEach((k,E)=>{let $=typeof E=="string"?E:typeof E?.id=="string"?E.id:"",G=m.nodes.find(D=>D.id===$);if(!$){b.warn("\u26A0\uFE0F Invalid or missing stateId from key:",JSON.stringify(E));return}let O=n.node()?.querySelectorAll("g.node, g.rough-node"),d;if(O?.forEach(D=>{let R=D.textContent?.trim();(D.id===G?.domId||R===$)&&(d=D)}),!d){b.warn("\u26A0\uFE0F Could not find node matching text:",$);return}let w=d.parentNode;if(!w){b.warn("\u26A0\uFE0F Node has no parent, cannot wrap:",$);return}let _=document.createElementNS("http://www.w3.org/2000/svg","a"),N=k.url.replace(/^"+|"+$/g,"");if(_.setAttributeNS("http://www.w3.org/1999/xlink","xlink:href",N),_.setAttribute("target","_blank"),k.tooltip){let D=k.tooltip.replace(/^"+|"+$/g,"");_.setAttribute("title",D),d.setAttribute("title",D)}w.replaceChild(_,d),_.appendChild(d),b.info("\u{1F517} Wrapped node in <a> tag for:",$,k.url)})}catch(k){b.error("\u274C Error injecting clickable links:",k)}Vt.insertTitle(n,"statediagramTitleText",l?.titleTopMargin??25,s.db.getDiagramTitle()),Qt(n,f,it,l?.useMaxWidth??!0)},"draw"),Xe={getClasses:Ue,draw:Ke,getDir:me},v={START_NODE:"[*]",START_TYPE:"start",END_NODE:"[*]",END_TYPE:"end",COLOR_KEYWORD:"color",FILL_KEYWORD:"fill",BG_FILL:"bgFill",STYLECLASS_SEP:","},ie=u(()=>new Map,"newClassesList"),re=u(()=>({relations:[],states:new Map,documents:{}}),"newDoc"),mt=u(t=>JSON.parse(JSON.stringify(t)),"clone"),He=class{constructor(t){this.version=t,this.nodes=[],this.edges=[],this.rootDoc=[],this.classes=ie(),this.documents={root:re()},this.currentDocument=this.documents.root,this.startEndCount=0,this.dividerCnt=0,this.links=new Map,this.funs=[],this.getAccTitle=Pt,this.setAccTitle=Bt,this.getAccDescription=Gt,this.setAccDescription=Yt,this.setDiagramTitle=Wt,this.getDiagramTitle=jt,this.clear(),this.setRootDoc=this.setRootDoc.bind(this),this.getDividerId=this.getDividerId.bind(this),this.setDirection=this.setDirection.bind(this),this.trimColon=this.trimColon.bind(this),this.bindFunctions=this.bindFunctions.bind(this)}static{u(this,"StateDB")}static{this.relationType={AGGREGATION:0,EXTENSION:1,COMPOSITION:2,DEPENDENCY:3}}extract(t){this.clear(!0);for(let s of Array.isArray(t)?t:t.doc)switch(s.stmt){case q:this.addState(s.id.trim(),s.type,s.doc,s.description,s.note);break;case wt:this.addRelation(s.state1,s.state2,s.description);break;case Te:this.addStyleClass(s.id.trim(),s.classes);break;case Ee:this.handleStyleDef(s);break;case De:this.setCssClass(s.id.trim(),s.styleClass);break;case"click":this.addLink(s.id,s.url,s.tooltip);break}let e=this.getStates(),o=A();Me(),tt(void 0,this.getRootDocV2(),e,this.nodes,this.edges,!0,o.look,this.classes);for(let s of this.nodes)if(Array.isArray(s.label)){if(s.description=s.label.slice(1),s.isGroup&&s.description.length>0)throw new Error(`Group nodes can only have label. Remove the additional description for node [${s.id}]`);s.label=s.label[0]}}handleStyleDef(t){let e=t.id.trim().split(","),o=t.styleClass.split(",");for(let s of e){let h=this.getState(s);if(!h){let l=s.trim();this.addState(l),h=this.getState(l)}h&&(h.styles=o.map(l=>l.replace(/;/g,"")?.trim()))}}setRootDoc(t){b.info("Setting root doc",t),this.rootDoc=t,this.version===1?this.extract(t):this.extract(this.getRootDocV2())}docTranslator(t,e,o){if(e.stmt===wt){this.docTranslator(t,e.state1,!0),this.docTranslator(t,e.state2,!1);return}if(e.stmt===q&&(e.id===v.START_NODE?(e.id=t.id+(o?"_start":"_end"),e.start=o):e.id=e.id.trim()),e.stmt!==z&&e.stmt!==q||!e.doc)return;let s=[],h=[];for(let l of e.doc)if(l.type===ae){let p=mt(l);p.doc=mt(h),s.push(p),h=[]}else h.push(l);if(s.length>0&&h.length>0){let l={stmt:q,id:Ht(),type:"divider",doc:mt(h)};s.push(mt(l)),e.doc=s}e.doc.forEach(l=>this.docTranslator(e,l,!0))}getRootDocV2(){return this.docTranslator({id:z,stmt:z},{id:z,stmt:z,doc:this.rootDoc},!0),{id:z,doc:this.rootDoc}}addState(t,e=et,o=void 0,s=void 0,h=void 0,l=void 0,p=void 0,m=void 0){let n=t?.trim();if(!this.currentDocument.states.has(n))b.info("Adding state ",n,s),this.currentDocument.states.set(n,{stmt:q,id:n,descriptions:[],type:e,doc:o,note:h,classes:[],styles:[],textStyles:[]});else{let f=this.currentDocument.states.get(n);if(!f)throw new Error(`State not found: ${n}`);f.doc||(f.doc=o),f.type||(f.type=e)}if(s&&(b.info("Setting state description",n,s),(Array.isArray(s)?s:[s]).forEach(f=>this.addDescription(n,f.trim()))),h){let f=this.currentDocument.states.get(n);if(!f)throw new Error(`State not found: ${n}`);f.note=h,f.note.text=j.sanitizeText(f.note.text,A())}l&&(b.info("Setting state classes",n,l),(Array.isArray(l)?l:[l]).forEach(f=>this.setCssClass(n,f.trim()))),p&&(b.info("Setting state styles",n,p),(Array.isArray(p)?p:[p]).forEach(f=>this.setStyle(n,f.trim()))),m&&(b.info("Setting state styles",n,p),(Array.isArray(m)?m:[m]).forEach(f=>this.setTextStyle(n,f.trim())))}clear(t){this.nodes=[],this.edges=[],this.funs=[this.setupToolTips.bind(this)],this.documents={root:re()},this.currentDocument=this.documents.root,this.startEndCount=0,this.classes=ie(),t||(this.links=new Map,Ft())}getState(t){return this.currentDocument.states.get(t)}getStates(){return this.currentDocument.states}logDocuments(){b.info("Documents = ",this.documents)}getRelations(){return this.currentDocument.relations}addLink(t,e,o){this.links.set(t,{url:e,tooltip:o}),b.warn("Adding link",t,e,o)}getLinks(){return this.links}startIdIfNeeded(t=""){return t===v.START_NODE?(this.startEndCount++,`${v.START_TYPE}${this.startEndCount}`):t}startTypeIfNeeded(t="",e=et){return t===v.START_NODE?v.START_TYPE:e}endIdIfNeeded(t=""){return t===v.END_NODE?(this.startEndCount++,`${v.END_TYPE}${this.startEndCount}`):t}endTypeIfNeeded(t="",e=et){return t===v.END_NODE?v.END_TYPE:e}addRelationObjs(t,e,o=""){let s=this.startIdIfNeeded(t.id.trim()),h=this.startTypeIfNeeded(t.id.trim(),t.type),l=this.startIdIfNeeded(e.id.trim()),p=this.startTypeIfNeeded(e.id.trim(),e.type);this.addState(s,h,t.doc,t.description,t.note,t.classes,t.styles,t.textStyles),this.addState(l,p,e.doc,e.description,e.note,e.classes,e.styles,e.textStyles),this.currentDocument.relations.push({id1:s,id2:l,relationTitle:j.sanitizeText(o,A())})}addRelation(t,e,o){if(typeof t=="object"&&typeof e=="object")this.addRelationObjs(t,e,o);else if(typeof t=="string"&&typeof e=="string"){let s=this.startIdIfNeeded(t.trim()),h=this.startTypeIfNeeded(t),l=this.endIdIfNeeded(e.trim()),p=this.endTypeIfNeeded(e);this.addState(s,h),this.addState(l,p),this.currentDocument.relations.push({id1:s,id2:l,relationTitle:o?j.sanitizeText(o,A()):void 0})}}addDescription(t,e){let o=this.currentDocument.states.get(t),s=e.startsWith(":")?e.replace(":","").trim():e;o?.descriptions?.push(j.sanitizeText(s,A()))}cleanupLabel(t){return t.startsWith(":")?t.slice(2).trim():t.trim()}getDividerId(){return this.dividerCnt++,`divider-id-${this.dividerCnt}`}addStyleClass(t,e=""){this.classes.has(t)||this.classes.set(t,{id:t,styles:[],textStyles:[]});let o=this.classes.get(t);e&&o&&e.split(v.STYLECLASS_SEP).forEach(s=>{let h=s.replace(/([^;]*);/,"$1").trim();if(RegExp(v.COLOR_KEYWORD).exec(s)){let l=h.replace(v.FILL_KEYWORD,v.BG_FILL).replace(v.COLOR_KEYWORD,v.FILL_KEYWORD);o.textStyles.push(l)}o.styles.push(h)})}getClasses(){return this.classes}setupToolTips(t){let e=Jt();gt(t).select("svg").selectAll("g.node, g.rough-node").on("mouseover",o=>{let s=gt(o.currentTarget),h=s.attr("title");if(h===null)return;let l=o.currentTarget?.getBoundingClientRect();e.transition().duration(200).style("opacity",".9"),e.style("left",window.scrollX+l.left+(l.right-l.left)/2+"px").style("top",window.scrollY+l.bottom+"px"),e.html(Rt.sanitize(h)),s.classed("hover",!0)}).on("mouseout",o=>{e.transition().duration(500).style("opacity",0),gt(o.currentTarget).classed("hover",!1)})}setCssClass(t,e){t.split(",").forEach(o=>{let s=this.getState(o);if(!s){let h=o.trim();this.addState(h),s=this.getState(h)}s?.classes?.push(e)})}setStyle(t,e){this.getState(t)?.styles?.push(e)}setTextStyle(t,e){this.getState(t)?.textStyles?.push(e)}bindFunctions(t){this.funs.forEach(e=>{e(t)})}getDirectionStatement(){return this.rootDoc.find(t=>t.stmt==="dir")}getDirection(){return this.getDirectionStatement()?.value??"TB"}setDirection(t){let e=this.getDirectionStatement();e?e.value=t:this.rootDoc.unshift({stmt:"dir",value:t})}trimColon(t){return t.startsWith(":")?t.slice(1).trim():t.trim()}getData(){let t=A();for(let e of this.nodes)e.wrappingWidth??=t.state?.wrappingWidth,e.isGroup||(e.minWidth??=t.state?.minNodeWidth);return{nodes:this.nodes,edges:this.edges,other:{},config:t,direction:me(this.getRootDocV2())}}getConfig(){return A().state}},Ve=u(t=>{let{theme:e,bkgColorArray:o,borderColorArray:s}=t;if(!Ut(e,s))return"";let h=Kt(t.look),l=Mt(o),p="";for(let m=0;m<Xt(s);m++){let n=s[m],f=l?`fill: ${o[m%o.length]};`:"",k=`[data-look="${h}"][data-color-id="color-${m}"]`;p+=`

    /* The title strip: \`rect.outer\` spans the whole composite and \`rect.inner\` covers
       the body, so what stays visible of \`outer\` is the band behind the label. */
    ${k}.statediagram-cluster rect.outer {
      stroke: ${n};
      ${f}
    }

    ${k}.statediagram-cluster rect.inner {
      stroke: ${n};
    }

    /* Concurrency regions. Siblings of one composite share a slot, so a divided composite
       reads as one thing split into parts rather than as several composites. */
    ${k}.statediagram-cluster rect.divider {
      stroke: ${n};
      ${f}
    }

    /* handDrawn draws the same container as roughjs shapes rather than plain rects, so it
       needs its own rules. \`roundedWithTitle\` and \`divider\` name those groups \`outer\`,
       \`inner\` and \`divider\` to match the classic branch, which is what lets these
       discriminate -- a bare \`.statediagram-cluster path\` rule reached the body as well and
       tinted the whole composite, losing \`compositeBackground\` and diverging from what
       classic and neo do.

       roughjs emits two paths per shape and marks them: the filled shape carries
       \`stroke="none"\` and the sketched outline carries \`fill="none"\`. Splitting on that is
       what keeps \`fill\` off the outline -- a rough outline is open squiggles, not a closed
       region, so filling it produces smears -- and keeps \`stroke\` off the fill shape, which
       would otherwise gain an edge it was drawn without. */
    ${k}.statediagram-cluster .outer path[stroke='none'] {
      ${f}
    }

    ${k}.statediagram-cluster .outer path[fill='none'] {
      stroke: ${n};
    }

    /* No \`.inner\` rule on purpose. The body shape is left entirely alone under handDrawn,
       where a rect's \`inner\` counterpart cannot be recoloured safely: roughjs draws a
       hachure fill as *stroked* lines, so its fill paths carry \`fill="none"\` exactly like
       the outline and no selector separates them. An \`.inner\` stroke rule therefore
       repainted the hatching of every alt composite in the palette colour instead of
       leaving it on \`altBackground\`. The container still reads as palette-coloured: the
       \`outer\` shape spans the whole composite, so its outline already frames the body. */

    /* Regions split the same way, which is why \`divider\` fills solid rather than taking
       roughjs's default hachure -- see the note on that call. Hatched, both of its paths
       carried \`fill="none"\` and these two rules degenerated: the tint matched nothing and
       the border rule repainted the hatching. */
    ${k}.statediagram-cluster .divider path[stroke='none'] {
      ${f}
    }

    ${k}.statediagram-cluster .divider path[fill='none'] {
      stroke: ${n};
    }
    `}return p},"genColor"),ze=u(t=>`
${Ve(t)}
defs [id$="-barbEnd"] {
    fill: ${t.transitionColor};
    stroke: ${t.transitionColor};
  }
g.stateGroup text {
  fill: ${t.nodeBorder};
  stroke: none;
  font-size: 10px;
}
g.stateGroup text {
  fill: ${t.textColor};
  stroke: none;
  font-size: 10px;

}
g.stateGroup .state-title {
  font-weight: bolder;
  fill: ${t.stateLabelColor};
}

g.stateGroup rect {
  fill: ${t.mainBkg};
  stroke: ${t.nodeBorder};
}

g.stateGroup line {
  stroke: ${t.lineColor};
  stroke-width: ${t.strokeWidth||1};
}

.transition {
  stroke: ${t.transitionColor};
  stroke-width: ${t.strokeWidth||1};
  fill: none;
}

.stateGroup .composit {
  fill: ${t.background};
  border-bottom: 1px
}

.stateGroup .alt-composit {
  fill: #e0e0e0;
  border-bottom: 1px
}

.state-note {
  stroke: ${t.noteBorderColor};
  fill: ${t.noteBkgColor};

  text {
    fill: ${t.noteTextColor};
    stroke: none;
    font-size: 10px;
  }
}

.stateLabel .box {
  stroke: none;
  stroke-width: 0;
  fill: ${t.mainBkg};
  opacity: 0.5;
}

.edgeLabel .label rect {
  fill: ${t.labelBackgroundColor};
  opacity: 0.5;
}
.edgeLabel {
  background-color: ${t.edgeLabelBackground};
  p {
    background-color: ${t.edgeLabelBackground};
  }
  rect {
    opacity: 0.5;
    background-color: ${t.edgeLabelBackground};
    fill: ${t.edgeLabelBackground};
  }
  text-align: center;
}
.edgeLabel .label text {
  fill: ${t.transitionLabelColor||t.tertiaryTextColor};
}
.label div .edgeLabel {
  color: ${t.transitionLabelColor||t.tertiaryTextColor};
}

.stateLabel text {
  fill: ${t.stateLabelColor};
  font-size: 10px;
  font-weight: bold;
}

.node circle.state-start {
  fill: ${t.specialStateColor};
  stroke: ${t.specialStateColor};
}

.node .fork-join {
  fill: ${t.specialStateColor};
  stroke: ${t.specialStateColor};
}

.node circle.state-end {
  fill: ${t.innerEndBackground};
  stroke: ${t.background};
  stroke-width: 1.5
}
.end-state-inner {
  fill: ${t.compositeBackground||t.background};
  // stroke: ${t.background};
  stroke-width: 1.5
}

.node rect {
  fill: ${t.stateBkg||t.mainBkg};
  stroke: ${t.stateBorder||t.nodeBorder};
  stroke-width: ${t.strokeWidth||1}px;
}
.node polygon {
  fill: ${t.mainBkg};
  stroke: ${t.stateBorder||t.nodeBorder};;
  stroke-width: ${t.strokeWidth||1}px;
}
[id$="-barbEnd"] {
  fill: ${t.lineColor};
}

.statediagram-cluster rect {
  fill: ${t.compositeTitleBackground};
  stroke: ${t.stateBorder||t.nodeBorder};
  stroke-width: ${t.strokeWidth||1}px;
}

.cluster-label, .nodeLabel {
  color: ${t.stateLabelColor};
  // line-height: 1;
}

.statediagram-cluster rect.outer {
  rx: 5px;
  ry: 5px;
}
.statediagram-state .divider {
  stroke: ${t.stateBorder||t.nodeBorder};
}

.statediagram-state .title-state {
  rx: 5px;
  ry: 5px;
}
.statediagram-cluster.statediagram-cluster .inner {
  fill: ${t.compositeBackground||t.background};
}
.statediagram-cluster.statediagram-cluster-alt .inner {
  fill: ${t.altBackground?t.altBackground:"#efefef"};
}

.statediagram-cluster .inner {
  rx:0;
  ry:0;
}

.statediagram-state rect.basic {
  rx: 5px;
  ry: 5px;
}
.statediagram-state rect.divider {
  stroke-dasharray: 10,10;
  fill: ${t.altBackground?t.altBackground:"#efefef"};
}

.note-edge {
  stroke-dasharray: 5;
}

.statediagram-note rect {
  fill: ${t.noteBkgColor};
  stroke: ${t.noteBorderColor};
  stroke-width: 1px;
  rx: 0;
  ry: 0;
}
.statediagram-note rect {
  fill: ${t.noteBkgColor};
  stroke: ${t.noteBorderColor};
  stroke-width: 1px;
  rx: 0;
  ry: 0;
}

.statediagram-note text {
  fill: ${t.noteTextColor};
}

.statediagram-note .nodeLabel {
  color: ${t.noteTextColor};
}
.statediagram .edgeLabel {
  color: red; // ${t.noteTextColor};
}

[id$="-dependencyStart"], [id$="-dependencyEnd"] {
  fill: ${t.lineColor};
  stroke: ${t.lineColor};
  stroke-width: ${t.strokeWidth||1};
}

.statediagramTitleText {
  text-anchor: middle;
  font-size: 18px;
  fill: ${t.textColor};
}

[data-look="neo"].statediagram-cluster rect {
  fill: ${t.mainBkg};
  stroke: ${t.useGradient?"url("+t.svgId+"-gradient)":t.stateBorder||t.nodeBorder};
  stroke-width: ${t.strokeWidth??1};
}
[data-look="neo"].statediagram-cluster rect.outer {
  rx: ${t.radius}px;
  ry: ${t.radius}px;
  filter: ${t.dropShadow?t.dropShadow.replace("url(#drop-shadow)",`url(${t.svgId}-drop-shadow)`):"none"}
}
`,"getStyles"),qe=ze,Ss={parser:_e,get db(){return new He(2)},renderer:Xe,styles:qe,init:u(t=>{t.state||(t.state={}),t.state.arrowMarkerAbsolute=t.arrowMarkerAbsolute},"init")};export{Ss as diagram};
