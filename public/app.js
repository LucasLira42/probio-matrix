const $ = (id) => document.getElementById(id);

// Sliders live labels
$("sweetness").addEventListener("input", (e) => {
  $("sweet-val").textContent = e.target.value;
});
$("acidity").addEventListener("input", (e) => {
  $("acid-val").textContent = e.target.value;
});

// Tabs
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    $(btn.dataset.tab).classList.add("active");
  });
});

// Health check
async function checkHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    $("api-status").textContent = `Online · Gemini: ${data.sources.gemini_ai}`;
  } catch {
    $("api-status").textContent = "API Offline";
  }
}
checkHealth();

// Recommendations
$("btn-recommend").addEventListener("click", async () => {
  const foods = $("preferred-foods")
    .value.split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const restrictions = Array.from(
    document.querySelectorAll("#restriction-chips input:checked")
  ).map((el) => el.value);

  const payload = {
    preferred_foods: foods.length ? foods : ["Iogurte"],
    dietary_restrictions: restrictions,
    has_aplv: $("has-aplv").checked,
    is_immunocompromised: $("is-immuno").checked,
    prefer_plant_based: $("prefer-plant").checked,
    health_goals: [$("health-goal").value],
    sensory_preferences: {
      desired_sweetness: Number($("sweetness").value),
      acidity_tolerance: Number($("acidity").value),
      preferred_texture: $("texture").value,
      fermented_habit_high: $("fermented-habit").checked,
    },
    max_results: 5,
  };

  const out = $("rec-output");
  out.classList.remove("empty-state");
  out.innerHTML = "<p>🔬 Querying BacDive, Probio-Ichnos, Amazon Reviews 2023 & Gemini AI...</p>";

  try {
    const res = await fetch("/api/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(JSON.stringify(data));

    const recsHtml = (data.recommendations || [])
      .map((r, idx) => {
        const d = r.compatibility_details;
        return `
          <div class="rec-card">
            <div class="rec-header">
              <strong>#${idx + 1} ${r.strain.name} → ${r.food_matrix.name}</strong>
              <span class="score-badge">${Math.round(r.compatibility_score * 100)}% match</span>
            </div>
            <div class="metrics">
              <span>Status: ${r.strain.safety_status}</span>
              <span>Dose: ${r.strain.recommended_dose_cfu} CFU (${d.anvisa_dose_compliant ? "✅ ANVISA" : "⚠️"})</span>
              <span>Sensory: ${Math.round(d.sensory_match_score * 100)}%</span>
              <span>Survival: ${d.survival_estimate}</span>
            </div>
            <p style="font-size:0.86rem;margin:8px 0 0;">${d.notes}</p>
          </div>
        `;
      })
      .join("");

    out.innerHTML = `
      <h2>🤖 AI Synthesis</h2>
      <div class="ai-box">${escapeHtml(data.ai_summary || "")}</div>
      <h2 style="margin-top:20px;">📊 Ranked Pairings</h2>
      ${recsHtml}
      <p style="color:var(--muted);font-size:0.8rem;margin-top:16px;">
        Sources: ${(data.data_sources_used || []).join(" · ")}
      </p>
    `;
  } catch (err) {
    out.innerHTML = `<p style="color:#f87171;">Error: ${escapeHtml(String(err))}</p>`;
  }
});

// Consumer Insights
$("btn-insights").addEventListener("click", async () => {
  const q = $("insights-query").value || "probiotic yogurt";
  const out = $("insights-output");
  out.innerHTML = "<p>Loading...</p>";
  const res = await fetch(`/api/consumers/insights?query=${encodeURIComponent(q)}&limit=5`);
  const data = await res.json();

  const reviewsHtml = (data.insights || [])
    .map(
      (i) => `
      <div class="rec-card">
        <strong>⭐ ${i.rating ?? "?"} — ${escapeHtml(i.title)}</strong>
        <p style="font-size:0.88rem;">${escapeHtml(i.text)}</p>
        <small style="color:var(--muted);">Signals: ${i.sensory_signals.join(", ")} · ${i.source}</small>
      </div>`
    )
    .join("");

  const benchHtml = (data.market_benchmarks || [])
    .map((b) => `<li>${escapeHtml(b)}</li>`)
    .join("");

  out.innerHTML = `${reviewsHtml}<h3 style="margin-top:16px;">📚 Brazilian Literature & Market Benchmarks</h3><ul>${benchHtml}</ul>`;
});

// Search Strains
$("btn-strains").addEventListener("click", async () => {
  const q = $("strain-query").value.trim();
  if (q.length < 2) return;
  const out = $("strains-output");
  out.innerHTML = "<p>Searching...</p>";
  const res = await fetch("/api/search/strains", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: q, limit: 10 }),
  });
  const data = await res.json();
  out.innerHTML = (data.results || [])
    .map(
      (s) => `
      <div class="rec-card">
        <strong>🦠 ${escapeHtml(s.name)}</strong> (${s.safety_status})
        <p style="font-size:0.86rem;">Benefits: ${(s.health_benefits || []).slice(0, 3).join("; ") || "N/A"}</p>
      </div>`
    )
    .join("");
});

// Load Matrices
$("btn-matrices").addEventListener("click", async () => {
  const cat = $("matrix-cat").value;
  const url = cat ? `/api/search/foods?category=${encodeURIComponent(cat)}&limit=30` : "/api/search/foods?limit=30";
  const res = await fetch(url);
  const matrices = await res.json();
  $("matrices-output").innerHTML = matrices
    .map(
      (m) => `
      <div class="rec-card">
        <strong>${m.is_plant_based ? "🌱" : "🍮"} ${escapeHtml(m.name)}</strong> (${m.category})
        <p style="font-size:0.86rem;">${escapeHtml(m.description)}</p>
        <div class="metrics">
          <span>Sweetness: ${m.sensory_profile.sweetness}/10</span>
          <span>Acidity: ${m.sensory_profile.acidity}/10</span>
          <span>Creaminess: ${m.sensory_profile.creaminess}/10</span>
          <span>pH: ${m.properties.ph_range[0]}–${m.properties.ph_range[1]}</span>
        </div>
      </div>`
    )
    .join("");
});

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
