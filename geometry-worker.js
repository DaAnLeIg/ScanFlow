'use strict';
importScripts('geometry.js?v=4.0.10');
self.onmessage=e=>{let {id,data,w,h,opts,detectOnly}=e.data;try{if(detectOnly){let model=ScanGeometry.detectRGBA(data,w,h,true);self.postMessage({id,model});return}let result=ScanGeometry.process(data,w,h,opts);self.postMessage({id,...result},[result.data.buffer])}catch(error){self.postMessage({id,error:String(error.message||error)})}};

