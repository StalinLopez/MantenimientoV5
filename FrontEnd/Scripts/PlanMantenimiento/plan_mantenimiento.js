/* Cargador compatible con el HTML original. */
(()=>{
 const base=new URL("./",document.currentScript.src);
 const modules=["config.js","calculos.js","datos.js","validacion_sap.js","filtros.js","vista.js","exportacion.js","inicio.js"];
 const load=name=>new Promise((resolve,reject)=>{
    const el=document.createElement("script");
    el.src=new URL(name,base).href;
    el.onload=resolve;
    el.onerror=()=>reject(new Error("No se pudo cargar "+name));
    document.head.append(el);});
 (async()=>{
    for(const name of modules)await load(name);
    if(document.readyState==="loading")
        document.addEventListener("DOMContentLoaded",init,{once:true});
    else await init();})().catch(e=>{
        console.error(e);
        const el=document.getElementById("resultSummary");
        if(el)el.textContent=e.message;else alert(e.message);});
})();
