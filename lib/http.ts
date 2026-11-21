export async function readJson(request: Request, limit: number): Promise<unknown> {
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) throw new Error("Send a JSON document.");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("The request is empty.");
  let count = 0;
  let text = "";
  const decoder = new TextDecoder();
  while (true) {
    const {value, done} = await reader.read();
    if (done) break;
    count += value.length;
    if (count > limit) {await reader.cancel(); throw new Error("The case is too large. Shorten the documents and retry.");}
    text += decoder.decode(value, {stream:true});
  }
  try {return JSON.parse(text + decoder.decode());} catch {throw new Error("The request could not be read.");}
}

const usage = new Map<string,{count:number; until:number}>();
export function reserveRun(keys:string[], limit:number, now = Date.now()): boolean {
  for (const [key,bucket] of usage) if (bucket.until <= now) usage.delete(key);
  if (usage.size > 10000 || keys.some(key=>(usage.get(key)?.count ?? 0)>=limit)) return false;
  for (const key of keys) {
    const current = usage.get(key) ?? {count:0,until:now + 3600000};
    current.count++; usage.set(key,current);
  }
  return true;
}
