import assert from "node:assert/strict";
import test from "node:test";

async function render(pathname = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(new URL(pathname, "http://localhost/"), {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("server-renders the coding intelligence research showcase", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Coding Intelligence Field Study \| Assistants, Models, Orchestration<\/title>/i);
  assert.match(html, /How coding assistants/);
  assert.match(html, /The strongest setup is a portfolio, not a winner/);
  assert.match(html, /Separate the product from the model/);
  assert.match(html, /End-to-end study flow/);
  assert.match(html, /T5 internal workflow/);
  assert.match(html, /Repeated for every counted observation/);
  assert.match(html, /20 counted observations/);
  assert.match(html, /Open the task behind every result/);
  assert.match(html, /Evidence index \/ T1–T10/);
  assert.match(html, /Concurrent event projector/);
  assert.match(html, /href="\/tasks\/#t10"/);
  assert.match(html, /Browse all public task briefs/);
  assert.doesNotMatch(html, /href="https:\/\/github\.com\/ammar-genai\/coding-assistant-benchmarking/);
  assert.match(html, /GPT-5\.6 Sol/);
  assert.match(html, /Claude Fable 5/);
  assert.match(html, /Qwen3\.8-27B/);
  assert.match(html, /Five models\. One neutral Pi harness/);
  assert.match(html, /3\.57×/);
  assert.match(html, /55\.115 s/);
  assert.match(html, /Frontier judgment at the top/);
  assert.match(html, /Evidence before impressions/);
  assert.match(html, /Observed account decrease/);
  assert.match(html, /Enter the research lab/);
  assert.match(html, /The evidence became working software/);
  assert.match(html, /property="og:image" content="http:\/\/localhost:3000\/og\.png"/i);
  assert.match(html, /name="twitter:card" content="summary_large_image"/i);
  assert.match(html, /Read the research paper/);
  assert.doesNotMatch(html, /class="tc-shell"/);
});

test("server-renders the self-contained public task briefs", async () => {
  const response = await render("/tasks");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>T1–T10 Public Task Briefs \| Coding Intelligence Field Study<\/title>/i);
  assert.match(html, /The work behind/);
  assert.match(html, /every score/);
  assert.match(html, /Map an unfamiliar repository/);
  assert.match(html, /Securitized-product trade capture/);
  assert.match(html, /Repair a concurrent event projector/);
  assert.match(html, /Authoritative private source paths/);
  assert.match(html, /benchmark\/tasks\/T10-event-projector\/prompt\.md/);
  assert.match(html, /No hidden tests, raw transcripts, credentials, or private run evidence/);
  assert.doesNotMatch(html, /href="https:\/\/github\.com\/ammar-genai\/coding-assistant-benchmarking/);
});

test("keeps the Ergo follow-up separate from the historical model ranking", async () => {
  const html = await (await render()).text();
  const section = html.match(/<section[^>]*id="ergo-study"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section, "Ergo section is present");
  assert.match(section, /Amazon Ergo, through OpenCode/);
  assert.match(section, /do not enter the Phase 2 rankings/);
  assert.match(section, /T10 · Concurrent event projector · 1/);
  assert.match(section, /T10 · Concurrent event projector · 2/);
  assert.match(section, /OpenCode-reported cost/);
  assert.match(section, /href="\/ergo-study.json"/);
  assert.equal((section.match(/<tbody>[\s\S]*?<\/tbody>/)?.[0].match(/<tr>/g) ?? []).length, 6);
});

test("server-renders the synthetic trade capture workspace", async () => {
  const response = await render("/trade-capture");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>Securitized Products Trade Capture \| Synthetic Operations Lab<\/title>/i);
  assert.match(html, /Synthetic demo data only/);
  assert.match(html, /Trade ticket/);
  assert.match(html, /role="status"/);
  assert.match(html, /Ticket ready for input/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>Book trade<\/button>/);
  assert.match(html, /Complete required fields and resolve validation errors before booking/);
  assert.doesNotMatch(html, /aria-invalid="true"/);
  assert.match(html, /Today(?:&#x27;|')s synthetic securitized-product trades/);
  assert.match(html, /Trade review/);
  assert.match(html, /Active trades/);
  assert.match(html, /Gross principal/);
  assert.match(html, /tc-field-securityId/);
  assert.match(html, /<fieldset/);
  assert.match(html, /All products/);
  assert.match(html, /All statuses/);
  assert.match(html, /Largest current face/);
  assert.match(html, /SYNTH-TRADE-001/);
  assert.match(html, /Audit history/);
  assert.match(html, /role="region" aria-label="Trade blotter table" tabindex="0"/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /id="tc-ticket-title" tabindex="-1"/);
  assert.match(html, /id="tc-review-title" tabindex="-1"/);
});

test("server-renders the research application lab", async () => {
  const response = await render("/lab");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();

  assert.match(html, /The work behind/);
  assert.match(html, /Trade Capture Workspace/);
  assert.match(html, /Neutral Pi Harness/);
  assert.match(html, /Read-only Audit MCP/);
  assert.match(html, /A five-step audience demo/);
});

test("server-renders the evidence-based Control Room and homepage entry", async () => {
  const response = await render('/control-room');
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /AI Control Room \| Coding Intelligence Field Study/);
  assert.match(html, /Astra diagnoses/);
  assert.match(html, /Qwen stalls/);
  assert.match(html, /No agents are running/);
  assert.match(html, /Play replay/);
  assert.match(html, /Recorded run complete/);
  assert.match(html, /href="\/control-room\/operations-incident.json"/);
  assert.match(html, /href="\/operations\/"/);
  const home = await (await render()).text();
  assert.match(home, /href="\/control-room\/"/);
  assert.match(home, /Enter the AI Control Room/);
  assert.match(home, /RECORDED MULTI-ASSISTANT RUN/);
  assert.match(home, /href="\/adaptive-routing\/"/);
});

test("server-renders the adaptive routing task pack", async () => {
  const response = await render('/adaptive-routing');
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Adaptive Routing Lab \| Coding Intelligence Field Study/);
  assert.match(html, /Match the workflow/);
  assert.match(html, /12 standard patterns/);
  assert.match(html, /Recover a concurrent event system/);
  assert.match(html, /Repair a localized issue/);
  assert.match(html, /Restore a broken service environment/);
  assert.match(html, /Choose between implementation proposals/);
  assert.match(html, /Fix a reproducible edge-case bug in an existing repository with a narrow patch/);
  assert.match(html, /Diagnose and repair a multi-process service using logs, configuration, shell tools, and health checks/);
  assert.match(html, />SWE-bench ↗<\/a>/);
  assert.match(html, />Terminal-Bench ↗<\/a>/);
  assert.match(html, /Current evidence boundary/);
  assert.match(html, /href="\/control-room\/"/);
});
