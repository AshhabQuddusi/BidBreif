// Optional judge harness; the web app has no dependency on Playwright.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const scenarios = require("./scenarios.json");
const fixtures = path.join(__dirname,"fixtures");
const origin = new URL(process.argv[2] || "http://127.0.0.1:3000").origin;
const tokens = ["Northwind Health","SYN-4827","2026-11-12","CO-197"];

async function run(browser, s) {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(75000);
  const checks = [], readerAssets = new Set();
  const result = {id:s.id, checks, denialTranscript:"", actual:null, error:null};
  const check = (name,actual,expected) => checks.push({name,actual,expected,passed:JSON.stringify(actual)===JSON.stringify(expected)});
  context.on("request",request => {
    const url = new URL(request.url());
    if (url.origin===origin && url.pathname.startsWith("/readers/")) readerAssets.add(url.pathname);
  });
  try {
    // The correction flow keeps the fictional casebook clock fixed for repeatable deadline decisions.
    await page.goto(origin+"/?sample=DEMO-003");
    await page.getByRole("button",{name:"Review sample case"}).click();
    await page.getByRole("button",{name:"Correct source documents"}).click();
    const denial = page.getByLabel("Denial notice",{exact:true});
    const claim = page.getByLabel("Claim form",{exact:true});
    const analyze = page.getByRole("button",{name:"Analyze documents"});
    await denial.fill("");
    await claim.fill("");
    await page.getByLabel("Import claim form").setInputFiles(path.join(fixtures,s.claim));
    await page.waitForFunction(()=>document.getElementById("claimText")?.value.includes("SYNTHETIC CLAIM SUMMARY"));
    await page.getByLabel("Import denial notice").setInputFiles(path.join(fixtures,s.denial));
    if (s.outcome==="intake-error") {
      const alert = page.getByRole("alert").filter({hasText:/unreadable/i});
      await alert.waitFor();
      check("blank scan blocked before analysis",await analyze.isDisabled(),true);
      check("clear retry guidance",/clearer|paste/i.test(await alert.innerText()),true);
    } else {
      await page.waitForFunction(()=>document.getElementById("denialText")?.value.trim().length>8);
      result.denialTranscript = await denial.inputValue();
      const claimTranscript = await claim.inputValue();
      for (const token of s.ocrTokens || tokens) check("OCR token "+token,result.denialTranscript.includes(token),true);
      const next = page.waitForResponse(r=>new URL(r.url()).pathname==="/api/analyze" && r.request().method()==="POST");
      await analyze.click();
      const response = await next;
      if (response.status()!==200) throw new Error("Analysis HTTP "+response.status());
      const end = (await response.text()).trim().split("\n").map(line=>JSON.parse(line)).find(e=>e.packet);
      if (!end) throw new Error("Analysis stream returned no case packet.");
      const p = end.packet;
      result.actual = {outcome:p.outcome, category:p.category, deadline:p.deadline, claimId:p.fields.claimId.value,
        denialDate:p.fields.denialDate.value, denialCodes:p.fields.denialCodes.value, issues:p.issues, paragraphs:p.letter.length};
      check("fixture clock",p.asOf,"2026-11-21");
      check("local analysis",p.mode,"local");
      check("case disposition",p.outcome,s.outcome);
      for (const key of ["denialDate","claimId","deadline"]) check(key,result.actual[key],s[key]);
      check("reason code",p.fields.denialCodes.value,["197"]);
      check("letter presence",p.letter.length>0,s.outcome==="draft");
      if (s.conflict) {
        const candidates = p.fields[s.conflict.field].candidates || [];
        check("both conflicting values retained",candidates.map(item=>item.value),s.conflict.values);
        check("candidates say which document supplied each value",candidates.map(item=>item.document),["Denial notice","Claim form"]);
        check("each conflicting quote appears in its document",candidates.map(item=>
          (item.document==="Denial notice" ? result.denialTranscript : claimTranscript).includes(item.quote)),[true,true]);
      }
      if (s.outcome==="draft") {
        check("cited governing rule",p.letter.some(line=>line.citations.includes(s.policy)),true);
        check("missing evidence",p.evidence.filter(e=>!e.present).map(e=>e.label),[s.missing]);
      }
      await page.getByRole("heading",{name:s.outcome==="draft" ? "Appeal strategy" : "Review decision"}).waitFor();
    }
    check("OCR worker requested",readerAssets.has("/readers/worker.min.js"),true);
  } catch (error) { result.error=String(error.message).split("\n")[0]; }
  finally { await context.close(); }
  return {...result,readerAssets:[...readerAssets].sort(),passed:result.error===null && checks.length>0 && checks.every(c=>c.passed)};
}

(async()=>{
  const browser=await chromium.launch({headless:true, ...(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {}),
    args:["--disable-background-networking","--disable-crash-reporter"]});
  try {
    const results=[];
    for (const s of scenarios) {
      const result=await run(browser,s);
      results.push(result);
      console.log((result.passed?"PASS ":"FAIL ")+s.id, result.error || result.checks.filter(c=>!c.passed).map(c=>c.name).join(", "));
    }
    const hashes=Object.fromEntries(fs.readdirSync(fixtures).sort().map(file=>[file,crypto.createHash("sha256").update(fs.readFileSync(path.join(fixtures,file))).digest("hex")]));
    const record={runAt:new Date().toISOString(),mode:"local",browserVersion:browser.version(),syntheticReviewDate:"2026-11-21",inputSHA256:hashes,
      passed:results.filter(r=>r.passed).length,total:results.length,results};
    fs.writeFileSync(path.join(__dirname,"results.json"),JSON.stringify(record,null,2)+"\n");
    if (record.passed!==record.total) process.exitCode=1;
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
