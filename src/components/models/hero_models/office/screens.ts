import * as THREE from "three";

/* ──────────────────────────────────────────────────────────────
   Live screen content painted to canvases. Each painter redraws
   from a time value, so screens show code being typed, logs
   streaming, pipelines progressing, etc. Rooms repaint only
   while they're on screen.
   ────────────────────────────────────────────────────────────── */

export type ScreenKind =
  | "react"
  | "preview"
  | "java"
  | "logs"
  | "apidocs"
  | "python"
  | "chat"
  | "sql"
  | "dashboard"
  | "pipeline"
  | "cluster"
  | "terraform";

const W = 1024;
const H = 640;
const MONO = '"JetBrains Mono", "SF Mono", Menlo, monospace';
const SANS = '"Geist Variable", Inter, system-ui, sans-serif';

const C = {
  bg: "#0d1117",
  panel: "#161b22",
  line: "#21262d",
  text: "#c9d1d9",
  dim: "#6e7681",
  kw: "#ff7b72",
  str: "#a5d6ff",
  fn: "#d2a8ff",
  type: "#79c0ff",
  num: "#f2cc60",
  com: "#8b949e",
  green: "#3fb950",
  yellow: "#d29922",
  red: "#f85149",
  violet: "#a855f7",
  cyan: "#22d3ee",
  pink: "#e879f9",
};

const CODE: Record<"react" | "java" | "python" | "sql" | "terraform", { file: string; lines: string[] }> = {
  react: {
    file: "ProjectGrid.tsx",
    lines: [
      'import { motion } from "framer-motion";',
      'import { useProjects } from "@/hooks/useProjects";',
      "",
      "export function ProjectGrid({ filter }: Props) {",
      "  const { data, isLoading } = useProjects(filter);",
      "  if (isLoading) return <GridSkeleton count={6} />;",
      "",
      "  return (",
      '    <section className="grid gap-6 md:grid-cols-3">',
      "      {data.map((p, i) => (",
      "        <motion.article",
      "          key={p.id}",
      "          initial={{ opacity: 0, y: 24 }}",
      "          animate={{ opacity: 1, y: 0 }}",
      "          transition={{ delay: i * 0.06 }}",
      '          className="rounded-2xl border p-6"',
      "        >",
      "          <ProjectCard project={p} />",
      "        </motion.article>",
      "      ))}",
      "    </section>",
      "  );",
      "}",
    ],
  },
  java: {
    file: "OrderController.java",
    lines: [
      "@RestController",
      '@RequestMapping("/api/v1/orders")',
      "@RequiredArgsConstructor",
      "public class OrderController {",
      "",
      "  private final OrderService orders;",
      "",
      '  @GetMapping("/{id}")',
      '  @PreAuthorize("hasScope(\'orders:read\')")',
      "  public ResponseEntity<OrderDto> get(@PathVariable UUID id) {",
      "    return orders.find(id)",
      "        .map(ResponseEntity::ok)",
      "        .orElseThrow(() -> new NotFoundException(id));",
      "  }",
      "",
      "  @PostMapping",
      "  @CircuitBreaker(name = \"payments\", fallbackMethod = \"queue\")",
      "  public OrderDto create(@Valid @RequestBody CreateOrder cmd) {",
      "    var order = orders.place(cmd);",
      '    events.publish("order.created", order);',
      "    return OrderDto.from(order);",
      "  }",
      "}",
    ],
  },
  python: {
    file: "rag_pipeline.py",
    lines: [
      "from langchain_core.prompts import ChatPromptTemplate",
      "from langchain_postgres import PGVector",
      "from langgraph.graph import StateGraph, END",
      "",
      "store = PGVector(embeddings=embed, collection_name=\"docs\")",
      "retriever = store.as_retriever(search_kwargs={\"k\": 5})",
      "",
      "def retrieve(state: RAGState) -> RAGState:",
      "    docs = retriever.invoke(state[\"question\"])",
      "    return {**state, \"context\": rerank(docs)[:3]}",
      "",
      "def generate(state: RAGState) -> RAGState:",
      "    answer = (prompt | llm).invoke(state)",
      "    return {**state, \"answer\": answer.content}",
      "",
      "graph = StateGraph(RAGState)",
      'graph.add_node("retrieve", retrieve)',
      'graph.add_node("generate", generate)',
      'graph.add_edge("retrieve", "generate")',
      'graph.add_edge("generate", END)',
      'graph.set_entry_point("retrieve")',
      "app = graph.compile()",
    ],
  },
  sql: {
    file: "revenue_by_region.sql",
    lines: [
      "WITH monthly AS (",
      "  SELECT region,",
      "         date_trunc('month', created_at) AS month,",
      "         SUM(total) AS revenue",
      "  FROM orders o",
      "  JOIN customers c ON c.id = o.customer_id",
      "  WHERE o.status = 'PAID'",
      "  GROUP BY 1, 2",
      ")",
      "SELECT region, month, revenue,",
      "       revenue - LAG(revenue) OVER w AS delta",
      "FROM monthly",
      "WINDOW w AS (PARTITION BY region ORDER BY month)",
      "ORDER BY month DESC, revenue DESC;",
    ],
  },
  terraform: {
    file: "eks.tf",
    lines: [
      'module "eks" {',
      '  source          = "terraform-aws-modules/eks/aws"',
      '  cluster_name    = "prod-core"',
      '  cluster_version = "1.31"',
      "",
      "  eks_managed_node_groups = {",
      "    general = {",
      '      instance_types = ["m7g.large"]',
      "      min_size       = 3",
      "      max_size       = 12",
      "    }",
      "  }",
      "}",
    ],
  },
};

const KEYWORDS =
  /\b(import|from|export|function|const|let|var|return|if|else|public|private|final|class|new|def|async|await|module|source|SELECT|FROM|WHERE|JOIN|ON|GROUP|BY|ORDER|WITH|AS|SUM|OVER|WINDOW|PARTITION|DESC|LAG|var)\b/g;

function drawCodeLine(ctx: CanvasRenderingContext2D, line: string, x: number, y: number) {
  // Tiny tokenizer: strings, comments, keywords, decorators, numbers, calls
  const re = /("[^"]*"?|'[^']*'?|\/\/.*|#.*|@\w+|\b\d+(\.\d+)?\b|\b[A-Za-z_]\w*(?=\()|\b[A-Z]\w*\b|\b\w+\b|[^\w\s]+|\s+)/g;
  let m: RegExpExecArray | null;
  let cx = x;
  while ((m = re.exec(line))) {
    const tok = m[0];
    let col = C.text;
    if (/^["']/.test(tok)) col = C.str;
    else if (/^(\/\/|#)/.test(tok) && !/^#\w/.test(tok.slice(0, 2)) ) col = C.com;
    else if (/^@/.test(tok)) col = C.num;
    else if (/^\d/.test(tok)) col = C.num;
    else if (KEYWORDS.test(tok)) col = C.kw;
    else if (/^[A-Za-z_]\w*$/.test(tok) && line.slice(re.lastIndex, re.lastIndex + 1) === "(") col = C.fn;
    else if (/^[A-Z]\w*$/.test(tok)) col = C.type;
    else if (/^[^\w\s]+$/.test(tok)) col = "#8b949e";
    KEYWORDS.lastIndex = 0;
    ctx.fillStyle = col;
    ctx.fillText(tok, cx, y);
    cx += ctx.measureText(tok).width;
  }
}

function chrome(ctx: CanvasRenderingContext2D, title: string, accent: string) {
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.panel;
  ctx.fillRect(0, 0, W, 38);
  ["#ff5f57", "#febc2e", "#28c840"].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(22 + i * 22, 19, 6.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = C.dim;
  ctx.font = `500 15px ${SANS}`;
  ctx.fillText(title, 100, 25);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 37, W, 2);
}

function editor(ctx: CanvasRenderingContext2D, t: number, key: keyof typeof CODE, accent: string) {
  const { file, lines } = CODE[key];
  chrome(ctx, `${file} — workspace`, accent);
  // Sidebar
  ctx.fillStyle = "#0b0f14";
  ctx.fillRect(0, 39, 190, H - 39);
  ctx.font = `14px ${SANS}`;
  ["src", "  components", "  hooks", "  services", "  lib", "tests", "package.json", "README.md"].forEach((f, i) => {
    ctx.fillStyle = i === 2 ? C.text : C.dim;
    ctx.fillText(f, 18, 72 + i * 26);
  });
  // Tab
  ctx.fillStyle = C.bg;
  ctx.fillRect(190, 39, 230, 34);
  ctx.fillStyle = C.text;
  ctx.font = `14px ${SANS}`;
  ctx.fillText(file, 206, 61);
  ctx.fillStyle = accent;
  ctx.fillRect(190, 71, 230, 2);

  // Typed code
  const total = lines.reduce((a, l) => a + l.length + 1, 0);
  const cps = 26;
  const cycle = total / cps + 4;
  const typed = Math.min(total, Math.floor(((t % cycle) / cycle) * (cycle * cps)));
  ctx.font = `17px ${MONO}`;
  let left = typed;
  let curX = 260;
  let curY = 108;
  const scroll = Math.max(0, lines.length - 20);
  const typedLines = lines.findIndex((_, i) => lines.slice(0, i + 1).reduce((a, l) => a + l.length + 1, 0) >= typed);
  const offset = Math.max(0, Math.min(scroll, typedLines - 16));
  lines.forEach((line, i) => {
    if (left <= 0) return;
    const shown = line.slice(0, Math.min(line.length, left));
    left -= line.length + 1;
    const y = 108 + (i - offset) * 25;
    if (y < 90 || y > H - 20) return;
    ctx.fillStyle = "#484f58";
    ctx.fillText(String(i + 1).padStart(2, " "), 206, y);
    drawCodeLine(ctx, shown, 260, y);
    curX = 260 + ctx.measureText(shown).width;
    curY = y;
  });
  if (Math.sin(t * 8) > 0) {
    ctx.fillStyle = accent;
    ctx.fillRect(curX + 2, curY - 16, 2.5, 21);
  }
  // Status bar
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(0, H - 26, W, 26);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#0b0b10";
  ctx.font = `600 13px ${SANS}`;
  ctx.fillText(`● main   ✓ 0 problems   Ln ${typedLines + 1}`, 14, H - 8);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function preview(ctx: CanvasRenderingContext2D, t: number) {
  chrome(ctx, "localhost:5173 — Preview", C.violet);
  ctx.fillStyle = "#fafafa";
  ctx.fillRect(0, 39, W, H - 39);
  ctx.fillStyle = "#111";
  ctx.font = `700 22px ${SANS}`;
  ctx.fillText("Northwind", 40, 84);
  ctx.font = `15px ${SANS}`;
  ctx.fillStyle = "#555";
  ["Product", "Pricing", "Docs"].forEach((n, i) => ctx.fillText(n, 640 + i * 100, 82));
  ctx.fillStyle = "#111";
  roundRect(ctx, 900, 62, 90, 32, 16);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText("Sign in", 918, 83);

  ctx.fillStyle = "#0a0a0a";
  ctx.font = `700 46px ${SANS}`;
  ctx.fillText("Ship interfaces", 40, 170);
  ctx.fillText("people love.", 40, 222);
  const g = ctx.createLinearGradient(40, 0, 420, 0);
  g.addColorStop(0, "#a855f7");
  g.addColorStop(1, "#6366f1");
  ctx.fillStyle = g;
  roundRect(ctx, 40, 252, 170, 46, 23);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = `600 16px ${SANS}`;
  ctx.fillText("Get started →", 66, 281);

  // Cards animate in like a hot reload
  const phase = (t * 0.35) % 1;
  for (let i = 0; i < 3; i++) {
    const k = Math.min(1, Math.max(0, phase * 4 - i * 0.4));
    const x = 40 + i * 320;
    ctx.globalAlpha = k;
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#e5e7eb";
    roundRect(ctx, x, 340 + (1 - k) * 24, 290, 230, 18);
    ctx.fill();
    ctx.stroke();
    const cg = ctx.createLinearGradient(x, 0, x + 290, 0);
    cg.addColorStop(0, ["#ede9fe", "#e0e7ff", "#fce7f3"][i]);
    cg.addColorStop(1, ["#ddd6fe", "#c7d2fe", "#fbcfe8"][i]);
    ctx.fillStyle = cg;
    roundRect(ctx, x + 16, 356 + (1 - k) * 24, 258, 120, 12);
    ctx.fill();
    ctx.fillStyle = "#111";
    ctx.font = `600 18px ${SANS}`;
    ctx.fillText(["Analytics", "Payments", "Workflows"][i], x + 18, 506 + (1 - k) * 24);
    ctx.fillStyle = "#6b7280";
    ctx.font = `14px ${SANS}`;
    ctx.fillText("Realtime, typed, accessible.", x + 18, 532 + (1 - k) * 24);
    ctx.globalAlpha = 1;
  }
  // Cursor
  const cx = 560 + Math.sin(t * 0.8) * 260;
  const cy = 300 + Math.sin(t * 1.3) * 120;
  ctx.fillStyle = "#111";
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx, cy + 22);
  ctx.lineTo(cx + 6, cy + 16);
  ctx.lineTo(cx + 14, cy + 16);
  ctx.closePath();
  ctx.fill();
}

const ENDPOINTS = [
  ["GET", "/api/v1/orders/8f2c…", 200],
  ["POST", "/api/v1/orders", 201],
  ["GET", "/api/v1/customers?page=2", 200],
  ["PUT", "/api/v1/inventory/sku-4412", 200],
  ["GET", "/api/v1/payments/status", 200],
  ["POST", "/api/v1/auth/token", 200],
  ["GET", "/api/v1/orders/unknown", 404],
  ["DELETE", "/api/v1/sessions/31", 204],
  ["POST", "/api/v1/webhooks/stripe", 202],
] as const;

function logs(ctx: CanvasRenderingContext2D, t: number) {
  chrome(ctx, "order-service — kubectl logs -f", C.type);
  ctx.font = `16px ${MONO}`;
  const rows = 22;
  const head = Math.floor(t * 3.2);
  for (let r = 0; r < rows; r++) {
    const n = head - rows + r;
    if (n < 0) continue;
    const [m, p, s] = ENDPOINTS[(n * 7) % ENDPOINTS.length];
    const ms = 6 + ((n * 37) % 90);
    const y = 68 + r * 25;
    const sec = String(n % 60).padStart(2, "0");
    ctx.fillStyle = C.dim;
    ctx.fillText(`12:04:${sec}`, 20, y);
    ctx.fillStyle = m === "GET" ? C.type : m === "POST" ? C.green : m === "PUT" ? C.yellow : C.red;
    ctx.fillText(m.padEnd(6, " "), 120, y);
    ctx.fillStyle = C.text;
    ctx.fillText(p, 200, y);
    ctx.fillStyle = s >= 400 ? C.yellow : C.green;
    ctx.fillText(String(s), 640, y);
    ctx.fillStyle = C.dim;
    ctx.fillText(`${ms}ms`, 700, y);
    ctx.fillStyle = "#30363d";
    ctx.fillRect(790, y - 10, 200, 6);
    ctx.fillStyle = ms > 70 ? C.yellow : C.green;
    ctx.fillRect(790, y - 10, ms * 2, 6);
  }
}

function apidocs(ctx: CanvasRenderingContext2D, t: number) {
  chrome(ctx, "Swagger UI — Orders API v1", C.green);
  ctx.font = `600 26px ${SANS}`;
  ctx.fillStyle = C.text;
  ctx.fillText("Orders API", 32, 92);
  ctx.font = `15px ${SANS}`;
  ctx.fillStyle = C.dim;
  ctx.fillText("OpenAPI 3.1 · OAuth2 · rate limit 1k rpm", 32, 120);
  const items = [
    ["GET", "/orders/{id}", "#61affe"],
    ["POST", "/orders", "#49cc90"],
    ["PUT", "/orders/{id}", "#fca130"],
    ["DELETE", "/orders/{id}", "#f93e3e"],
    ["GET", "/orders/{id}/events", "#61affe"],
  ];
  const open = Math.floor(t * 0.4) % items.length;
  let y = 150;
  items.forEach(([m, p, c], i) => {
    ctx.fillStyle = `${c}22`;
    roundRect(ctx, 32, y, W - 64, i === open ? 150 : 52, 8);
    ctx.fill();
    ctx.strokeStyle = c;
    ctx.stroke();
    ctx.fillStyle = c;
    roundRect(ctx, 44, y + 12, 84, 28, 5);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `700 14px ${SANS}`;
    ctx.fillText(m, 56, y + 31);
    ctx.fillStyle = C.text;
    ctx.font = `16px ${MONO}`;
    ctx.fillText(p, 146, y + 32);
    if (i === open) {
      ctx.fillStyle = "#0b0f14";
      roundRect(ctx, 44, y + 54, W - 88, 84, 6);
      ctx.fill();
      ctx.fillStyle = C.str;
      ctx.font = `15px ${MONO}`;
      ctx.fillText('{ "id": "8f2c…", "status": "PAID", "total": 129.00,', 60, y + 84);
      ctx.fillText('  "items": 3, "currency": "AED" }', 60, y + 112);
    }
    y += (i === open ? 150 : 52) + 10;
  });
}

function chat(ctx: CanvasRenderingContext2D, t: number) {
  chrome(ctx, "Knowledge Assistant — RAG", C.pink);
  const cycle = 14;
  const k = t % cycle;
  ctx.font = `16px ${SANS}`;
  // User bubble
  ctx.fillStyle = "#1f2937";
  roundRect(ctx, 380, 64, 610, 60, 16);
  ctx.fill();
  ctx.fillStyle = C.text;
  ctx.fillText("What's our refund policy for enterprise plans?", 404, 100);
  // Retrieval step
  if (k > 1.2) {
    ctx.fillStyle = C.dim;
    ctx.font = `14px ${MONO}`;
    ctx.fillText(`↳ retrieved ${Math.min(5, Math.floor((k - 1.2) * 4))} chunks · pgvector · 38ms`, 34, 158);
    ["policies/refunds.md", "contracts/enterprise.pdf", "faq/billing.md"].forEach((s, i) => {
      if (k < 1.6 + i * 0.3) return;
      ctx.fillStyle = "#2d1b3d";
      roundRect(ctx, 34 + i * 250, 172, 236, 32, 16);
      ctx.fill();
      ctx.fillStyle = C.pink;
      ctx.fillText(s, 50 + i * 250, 193);
    });
  }
  // Streaming answer
  if (k > 2.8) {
    const answer =
      "Enterprise plans can be refunded pro-rata within 30 days of renewal. Annual prepaid contracts are refundable for unused full months, minus any onboarding fees. Requests go through the account manager and are processed within 5–7 business days.";
    const n = Math.min(answer.length, Math.floor((k - 2.8) * 38));
    const shown = answer.slice(0, n);
    ctx.fillStyle = "#111827";
    roundRect(ctx, 34, 226, 720, 250, 16);
    ctx.fill();
    ctx.fillStyle = C.text;
    ctx.font = `17px ${SANS}`;
    const words = shown.split(" ");
    let line = "";
    let y = 262;
    for (const w of words) {
      if (ctx.measureText(line + w).width > 680) {
        ctx.fillText(line, 54, y);
        line = "";
        y += 28;
      }
      line += w + " ";
    }
    ctx.fillText(line, 54, y);
    if (n < answer.length && Math.sin(t * 10) > 0) {
      ctx.fillStyle = C.pink;
      ctx.fillRect(54 + ctx.measureText(line).width, y - 16, 9, 20);
    }
  }
  // Eval panel
  ctx.fillStyle = C.panel;
  roundRect(ctx, 780, 226, 210, 250, 14);
  ctx.fill();
  ctx.fillStyle = C.dim;
  ctx.font = `13px ${MONO}`;
  ctx.fillText("EVALS", 800, 254);
  [["faithfulness", 0.96], ["relevance", 0.92], ["latency p95", 0.71]].forEach(([n, val], i) => {
    const y = 290 + i * 60;
    ctx.fillStyle = C.text;
    ctx.fillText(String(n), 800, y);
    ctx.fillStyle = "#30363d";
    ctx.fillRect(800, y + 12, 170, 8);
    ctx.fillStyle = i === 2 ? C.yellow : C.green;
    ctx.fillRect(800, y + 12, 170 * (val as number), 8);
  });
  // Input
  ctx.fillStyle = C.panel;
  roundRect(ctx, 34, 520, 956, 64, 14);
  ctx.fill();
  ctx.fillStyle = C.dim;
  ctx.font = `16px ${SANS}`;
  ctx.fillText("Ask about your documents…", 58, 558);
}

function sqlResults(ctx: CanvasRenderingContext2D, t: number) {
  editor(ctx, t, "sql", C.cyan);
  const k = (t % 12) / 12;
  if (k < 0.55) return;
  ctx.fillStyle = "#0b1218";
  ctx.fillRect(190, 420, W - 190, 194);
  ctx.fillStyle = C.cyan;
  ctx.font = `600 13px ${SANS}`;
  ctx.fillText("RESULTS · 1,284 rows · 212 ms", 206, 444);
  const rows = [
    ["EMEA", "2026-11", "1,284,220", "+8.4%"],
    ["APAC", "2026-11", "  982,410", "+12.1%"],
    ["NA", "2026-11", "  871,005", "-1.9%"],
    ["LATAM", "2026-11", "  301,880", "+4.2%"],
  ];
  ctx.font = `15px ${MONO}`;
  rows.forEach((r, i) => {
    if (k < 0.6 + i * 0.05) return;
    const y = 476 + i * 28;
    r.forEach((c, j) => {
      ctx.fillStyle = j === 3 ? (c.startsWith("-") ? C.red : C.green) : C.text;
      ctx.fillText(c, 206 + j * 190, y);
    });
  });
}

function sparkline(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number, color: string, seed: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const px = x + (i / 60) * w;
    const v = 0.5 + 0.28 * Math.sin(i * 0.25 + t * 0.8 + seed) + 0.12 * Math.sin(i * 0.9 + t * 1.7 + seed * 2);
    const py = y + h - v * h;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.globalAlpha = 1;
}

function dashboard(ctx: CanvasRenderingContext2D, t: number) {
  chrome(ctx, "Grafana — Production overview", C.green);
  const tiles = [
    ["Requests / s", (1840 + Math.sin(t) * 120).toFixed(0), C.green],
    ["p95 latency", `${(84 + Math.sin(t * 0.7) * 9).toFixed(0)} ms`, C.yellow],
    ["Error rate", `${(0.12 + Math.abs(Math.sin(t * 0.3)) * 0.05).toFixed(2)}%`, C.green],
    ["Pods ready", "48 / 48", C.cyan],
  ];
  tiles.forEach(([label, value, col], i) => {
    const x = 24 + i * 248;
    ctx.fillStyle = C.panel;
    roundRect(ctx, x, 58, 232, 104, 10);
    ctx.fill();
    ctx.fillStyle = C.dim;
    ctx.font = `14px ${SANS}`;
    ctx.fillText(label, x + 16, 86);
    ctx.fillStyle = col;
    ctx.font = `700 36px ${SANS}`;
    ctx.fillText(value, x + 16, 138);
  });
  [
    [24, 178, 480, 200, C.green, 1],
    [520, 178, 480, 200, C.cyan, 2],
    [24, 394, 480, 210, C.violet, 3],
    [520, 394, 480, 210, C.yellow, 4],
  ].forEach(([x, y, w, h, col, s]) => {
    ctx.fillStyle = C.panel;
    roundRect(ctx, x as number, y as number, w as number, h as number, 10);
    ctx.fill();
    sparkline(ctx, (x as number) + 16, (y as number) + 30, (w as number) - 32, (h as number) - 46, t, col as string, s as number);
  });
}

function pipeline(ctx: CanvasRenderingContext2D, t: number) {
  chrome(ctx, "GitHub Actions — deploy.yml · main", C.green);
  const stages = ["Build", "Test", "Security scan", "Docker push", "Deploy (canary)", "Promote"];
  const cycle = 16;
  const k = (t % cycle) / cycle;
  ctx.font = `600 18px ${SANS}`;
  stages.forEach((s, i) => {
    const y = 74 + i * 82;
    const start = i / stages.length;
    const p = Math.min(1, Math.max(0, (k - start) * stages.length));
    ctx.fillStyle = C.panel;
    roundRect(ctx, 30, y, 960, 64, 12);
    ctx.fill();
    const done = p >= 1;
    ctx.fillStyle = done ? C.green : p > 0 ? C.yellow : "#30363d";
    ctx.beginPath();
    ctx.arc(64, y + 32, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0b0b10";
    ctx.font = `700 15px ${SANS}`;
    ctx.fillText(done ? "✓" : p > 0 ? "…" : "", 58, y + 38);
    ctx.fillStyle = C.text;
    ctx.font = `600 18px ${SANS}`;
    ctx.fillText(s, 96, y + 38);
    ctx.fillStyle = "#30363d";
    ctx.fillRect(420, y + 28, 440, 8);
    ctx.fillStyle = done ? C.green : C.yellow;
    ctx.fillRect(420, y + 28, 440 * p, 8);
    ctx.fillStyle = C.dim;
    ctx.font = `14px ${MONO}`;
    ctx.fillText(done ? `${12 + i * 9}s` : p > 0 ? "running" : "queued", 880, y + 38);
  });
}

function cluster(ctx: CanvasRenderingContext2D, t: number) {
  chrome(ctx, "k9s — prod-core / pods", C.cyan);
  ctx.font = `15px ${MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText("NAME                              READY  STATUS     CPU   MEM", 24, 72);
  const names = ["order-service", "payment-gateway", "auth-service", "search-api", "rag-worker", "web-frontend", "notifications", "ledger"];
  for (let i = 0; i < 18; i++) {
    const n = names[i % names.length];
    const id = ((i * 9301 + 49297) % 233280).toString(36).slice(0, 5);
    const rolling = Math.floor(t * 0.6) % 18 === i;
    const y = 102 + i * 28;
    ctx.fillStyle = rolling ? C.yellow : C.text;
    ctx.fillText(`${n}-7d9f-${id}`.padEnd(34, " "), 24, y);
    ctx.fillText(rolling ? "0/1" : "1/1", 370, y);
    ctx.fillStyle = rolling ? C.yellow : C.green;
    ctx.fillText(rolling ? "Creating" : "Running", 440, y);
    ctx.fillStyle = C.dim;
    ctx.fillText(`${(20 + ((i * 13 + Math.floor(t * 2)) % 60)).toString()}m`, 560, y);
    ctx.fillText(`${(120 + ((i * 29) % 300)).toString()}Mi`, 630, y);
  }
}

const PAINTERS: Record<ScreenKind, (ctx: CanvasRenderingContext2D, t: number) => void> = {
  react: (c, t) => editor(c, t, "react", C.violet),
  preview,
  java: (c, t) => editor(c, t, "java", "#818cf8"),
  logs,
  apidocs,
  python: (c, t) => editor(c, t, "python", C.pink),
  chat,
  sql: sqlResults,
  dashboard,
  pipeline,
  cluster,
  terraform: (c, t) => editor(c, t, "terraform", C.green),
};

export class ScreenPainter {
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private kind: ScreenKind;
  private seed: number;

  constructor(kind: ScreenKind, seed = 0, scale = 1) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.ctx.setTransform(scale, 0, 0, scale, 0, 0); // painters always draw at 1024×640
    this.kind = kind;
    this.seed = seed;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    // Upload as-is (no CPU-side flip) and flip with the UV transform instead
    this.texture.flipY = false;
    this.texture.repeat.set(1, -1);
    this.texture.offset.set(0, 1);
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.paint(seed);
  }

  paint(t: number) {
    PAINTERS[this.kind](this.ctx, t + this.seed);
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }
}
