import { z } from "zod";
import { readJson } from "../../../lib/http";
import { checkEdits } from "../../../lib/review";
const statement = z.object({text:z.string().min(1).max(3500),citations:z.array(z.string().max(50)).min(1).max(30)});
const schema = z.object({
  letter:z.array(statement).min(1).max(40), original:z.array(statement).min(1).max(40), reviewSeal:z.string().max(64),
  sources:z.array(z.object({id:z.string().max(50),text:z.string().max(19000),source:z.string().max(1000),title:z.string().max(500)})).max(120)
});
export async function POST(request:Request):Promise<Response> {
  try {
    const data = schema.safeParse(await readJson(request,300000));
    if (!data.success) return Response.json({issues:["Reopen the case and check the draft paragraphs and citations."]},{status:400});
    const {letter,original,sources,reviewSeal} = data.data;
    return Response.json({issues:checkEdits(letter,original,sources,reviewSeal)},{headers:{"Cache-Control":"no-store"}});
  } catch {return Response.json({issues:["The verification request could not be read. Retry with a shorter letter."]},{status:400});}
}
