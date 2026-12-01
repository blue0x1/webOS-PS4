/* Settings > Bluetooth: on/off, paired devices, nearby devices, pairing and connecting.
 * patch.py inserts this into the Settings bundle, so it uses the bundle's own names:
 * x (React), i (element creator: type, props, key, ...children), Zu (the page panel with its
 * title). The same logic as the status bar's Bluetooth popup, sized for a full page. */
__PS4BtPage=(function(){
var SVC="luna://com.webos.service.bluetooth2/";
function call(m,p,cb){var b=new PalmServiceBridge();b.onservicecallback=function(r){var j;try{j=JSON.parse(r)}catch(e){j={returnValue:false}}cb&&cb(j)};b.call(SVC+m,JSON.stringify(p||{}));return b}
function profileOf(d){
  var s=(d.serviceClasses||[]).map(function(c){return(c.mnemonic||"")+" "+(c.category||"")}).join(" ");
  if(/HID|\/hid/i.test(s))return"hid";
  if(/A2DP-sink/i.test(s))return"a2dp";
  if(/HFP|Handsfree|\/hfp/i.test(s))return"hfp";
  var major=(d.classOfDevice>>8)&31;
  if(major===5)return"hid";
  if(major===4)return"a2dp";
  return d.typeOfDevice==="ble"?"hid":"a2dp"}
function named(d){return!!d.name&&d.name.replace(/[-:]/g,"").toLowerCase()!==String(d.address).replace(/:/g,"").toLowerCase()}
function kind(d){var p=profileOf(d),m=(d.classOfDevice>>8)&31;return p==="a2dp"?"Audio":p==="hfp"?"Headset":p==="hid"?"Input device":m===1?"Computer":m===2?"Phone":"Device"}
var PAD="0 1.2rem";
var ROW={display:"flex",alignItems:"center",justifyContent:"space-between",padding:"0.7rem 1.2rem",margin:"0.35rem 0",borderRadius:"0.5rem",cursor:"pointer",background:"rgba(255,255,255,0.06)"};
var BTN={padding:"0.3rem 1.1rem",borderRadius:"1.5rem",background:"rgba(255,255,255,0.16)",fontSize:"1rem",marginLeft:"0.7rem",whiteSpace:"nowrap",cursor:"pointer"};
var HEAD={fontSize:"0.95rem",opacity:0.65,margin:"1.6rem 0 0.4rem",padding:PAD,display:"flex",justifyContent:"space-between",alignItems:"center",textTransform:"uppercase",letterSpacing:"0.05em"};
var NOTE={fontSize:"1rem",opacity:0.6,padding:"0.6rem 1.2rem"};
function Switch(props){
  return i("div",{onClick:props.disabled?void 0:props.onClick,style:{width:"3.4rem",height:"1.8rem",borderRadius:"1rem",position:"relative",cursor:props.disabled?"default":"pointer",
    background:props.on?"#4caf6e":"rgba(255,255,255,0.25)",opacity:props.disabled?0.5:1,transition:"background .15s",flex:"none"}},void 0,
    i("div",{style:{position:"absolute",top:"0.2rem",left:props.on?"1.8rem":"0.2rem",width:"1.4rem",height:"1.4rem",borderRadius:"50%",background:"#fff",transition:"left .15s"}}))}
function Body(){
  var S=x.useState,E=x.useEffect,h=i;
  var a=S(!1),on=a[0],setOn=a[1];
  var b=S(!0),busy=b[0],setBusy=b[1];
  var c=S([]),devs=c[0],setDevs=c[1];
  var d=S(!1),scan=d[0],setScan=d[1];
  var f=S(null),msg=f[0],setMsg=f[1];
  var g=S(""),pin=g[0],setPin=g[1];
  var n=S(""),name=n[0],setName=n[1];
  var K=x.useRef({}).current;
  function startScan(){K.scanning=!0;call("adapter/startDiscovery",{});clearTimeout(K.t);K.t=setTimeout(function(){call("adapter/cancelDiscovery",{});K.scanning=!1},30000)}
  function connect(dv){
    if(profileOf(dv)==="hid"){setMsg({text:(dv.name||"The device")+" connects by itself. Press its PS button (or any key) to connect.",address:dv.address});clearTimeout(K.hm);K.hm=setTimeout(function(){setMsg(function(m){return m&&m.address===dv.address&&!m.kind?null:m})},10000);return}
    setMsg({text:"Connecting to "+(dv.name||dv.address)+"…",address:dv.address});
    call(profileOf(dv)+"/connect",{address:dv.address},function(j){
      setMsg(j.returnValue===!1?{text:"Could not connect"+(j.errorText?": "+j.errorText:""),address:dv.address,kind:"error"}:null)})}
  E(function(){
    var alive=!0;
    K.st=call("adapter/getStatus",{subscribe:!0},function(j){
      if(!alive||!j.adapters||!j.adapters.length)return;
      var ad=j.adapters[0];setOn(!!ad.powered);setScan(!!ad.discovering);setName(ad.name||"");setBusy(!1)});
    K.dv=call("device/getStatus",{subscribe:!0},function(j){
      if(!alive||!j.devices)return;
      setDevs(j.devices);
      if(K.pairing){var p=j.devices.filter(function(x){return x.address===K.pairing&&x.paired})[0];
        if(p){K.pairing=null;connect(p)}}});
    return function(){alive=!1;clearTimeout(K.t);
      try{K.st.cancel();K.dv.cancel();K.pr&&K.pr.cancel()}catch(e){}
      if(K.scanning)call("adapter/cancelDiscovery",{})}},[]);
  E(function(){if(on&&!K.scanned){K.scanned=!0;startScan()}if(!on)K.scanned=!1},[on]);
  function toggle(){var v=!on;setOn(v);call("adapter/setState",{powered:v},function(j){j.returnValue===!1&&setOn(!v)})}
  function pair(dv){
    var who=dv.name||"the device";
    if(K.scanning){call("adapter/cancelDiscovery",{});K.scanning=!1}
    K.pairing=dv.address;
    setMsg({text:"Pairing with "+who+"…",address:dv.address});
    K.pr=call("adapter/pair",{address:dv.address,subscribe:!0},function(j){
      if(j.request==="confirmPasskey")setMsg({text:"Does "+who+" show "+j.passkey+"?",address:dv.address,kind:"confirm"});
      else if(j.request==="displayPasskey"||j.request==="displayPinCode")setMsg({text:"Type "+(j.passkey!=null?j.passkey:j.pincode)+" on "+who+", then press Enter on it.",address:dv.address});
      else if(j.request==="enterPinCode"||j.request==="enterPasskey"){setPin("");setMsg({text:"Enter the PIN for "+who+" (often 0000 or 1234).",address:dv.address,kind:j.request})}
      else if(j.returnValue===!1){K.pairing=null;setMsg({text:"Pairing failed"+(j.errorText?": "+j.errorText:""),address:dv.address,kind:"error"})}})}
  function answer(ok){
    var m=msg;if(!m)return;
    if(!ok){call("adapter/cancelPairing",{address:m.address});K.pairing=null;setMsg(null);return}
    if(m.kind==="confirm")call("adapter/supplyPasskeyConfirmation",{address:m.address,accept:!0});
    else if(m.kind==="enterPinCode")call("adapter/supplyPinCode",{address:m.address,pin:pin});
    else if(m.kind==="enterPasskey")call("adapter/supplyPasskey",{address:m.address,passkey:parseInt(pin,10)||0});
    setMsg({text:"Pairing…",address:m.address})}
  function disconnect(dv){
    var ps=dv.connectedProfiles&&dv.connectedProfiles.length?dv.connectedProfiles:[profileOf(dv)];
    ps.forEach(function(p){call(String(p).replace(/^\//,"")+"/disconnect",{address:dv.address})})}
  function forget(dv){call("adapter/unpair",{address:dv.address})}
  var mine=devs.filter(function(x){return x.paired});
  var near=devs.filter(function(x){return!x.paired&&named(x)}).sort(function(x,y){return(y.rssi||-200)-(x.rssi||-200)});
  function row(dv){
    var con=!!(dv.connectedProfiles&&dv.connectedProfiles.length);
    return h("div",{style:ROW,onClick:function(){dv.paired?(con?disconnect(dv):connect(dv)):pair(dv)}},dv.address,
      h("div",{style:{overflow:"hidden",minWidth:0}},void 0,
        h("div",{style:{fontSize:"1.15rem",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}},void 0,dv.name||dv.address),
        h("div",{style:{fontSize:"0.9rem",opacity:0.6,color:con?"#6fdc8c":void 0}},void 0,
          kind(dv)+" · "+(dv.paired?(con?"Connected · select to disconnect":"Paired · select to connect"):"Select to pair"))),
      dv.paired?h("div",{style:BTN,onClick:function(e){e.stopPropagation();forget(dv)}},void 0,"Forget"):null)}
  var asks=msg&&(msg.kind==="confirm"||msg.kind==="enterPinCode"||msg.kind==="enterPasskey");
  var box=msg?h("div",{style:{margin:"1rem 0",padding:"0.9rem 1.2rem",borderRadius:"0.5rem",fontSize:"1.05rem",background:msg.kind==="error"?"rgba(230,70,70,0.3)":"rgba(80,160,255,0.22)"}},void 0,
      h("div",{},void 0,msg.text),
      msg.kind==="enterPinCode"||msg.kind==="enterPasskey"?h("input",{value:pin,autoFocus:!0,inputMode:"numeric",onChange:function(e){setPin(e.target.value)},style:{width:"100%",boxSizing:"border-box",marginTop:"0.6rem",fontSize:"1.1rem",padding:"0.4rem 0.7rem",borderRadius:"0.4rem",border:"none"}}):null,
      asks||msg.kind==="error"?h("div",{style:{display:"flex",justifyContent:"flex-end",marginTop:"0.7rem"}},void 0,
        asks?h("div",{style:BTN,onClick:function(){answer(!1)}},void 0,"Cancel"):null,
        h("div",{style:BTN,onClick:function(){asks?answer(!0):setMsg(null)}},void 0,msg.kind==="confirm"?"Yes, pair":"OK")):null):null;
  return h("div",{style:{padding:"0.6rem 0 2rem",overflowY:"auto",maxHeight:"calc(100vh - 10rem)"}},void 0,
    h("div",{style:Object.assign({},ROW,{cursor:"default",background:"none",padding:"0.7rem 1.2rem"})},void 0,
      h("div",{},void 0,h("div",{style:{fontSize:"1.2rem"}},void 0,"Bluetooth"),
        h("div",{style:{fontSize:"0.9rem",opacity:0.6}},void 0,busy?"Loading…":on?"On"+(name?" · visible as "+name:""):"Off")),
      h(Switch,{on:on,disabled:busy,onClick:toggle})),
    on?h("div",{},void 0,
      box,
      mine.length?h("div",{style:HEAD},void 0,"My devices"):null,
      mine.length?h("div",{},void 0,mine.map(row)):null,
      h("div",{style:HEAD},void 0,h("span",{},void 0,"Available devices"),
        h("span",{style:{cursor:"pointer",textTransform:"none",textDecoration:scan?"none":"underline"},onClick:scan?void 0:startScan},void 0,scan?"Searching…":"Search again")),
      near.length?near.map(row):h("div",{style:NOTE},void 0,scan?"Looking for devices…":"No devices found. Put your device in pairing mode, then select Search again.")):
      h("div",{style:NOTE},void 0,"Turn Bluetooth on to connect headphones, speakers, keyboards and controllers."))}
return function BluetoothPage(props){return(0,pt.jsx)(Zu,Object.assign({},props,{children:i(Body,{})}))}
})()
