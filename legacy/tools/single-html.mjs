export function singleHtmlScript(assets, runtime, worker, main) {
  const encode = (x) => JSON.stringify(x).replaceAll("<", "\\u003c");
  // file:// opaque origin: the module worker must create its own runtime Blob.
  // GameKit retains the transport, proof, scheduling and fallback protocol.
  const workerFile = "data:text/javascript;base64," + Buffer.from(
    "const localRuntime=URL.createObjectURL(new Blob([" + encode(runtime) +
    "],{type:'text/javascript'}));self.addEventListener('message',e=>{if(e.data?.kind==='prepare')e.data.runtimeModuleUrl=localRuntime},{capture:true});\n" + worker,
    "utf8",
  ).toString("base64");
  return "globalThis.STONE_ASSETS=" + encode(assets) +
    ';const u=s=>URL.createObjectURL(new Blob([s],{type:"text/javascript"}));globalThis.STONE_RUNTIME=u(' +
    encode(runtime) + ');globalThis.STONE_WORKER=location.protocol==="file:"?' +
    encode(workerFile) + ":u(" + encode(worker) +
    ");try{await(await import(u(" + encode(main) +
    '))).startGame()}catch(e){document.querySelector("#caption").textContent=e.message;console.error(e);throw e}';
}
