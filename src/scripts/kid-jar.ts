import { allowanceProject, type AllowanceInput, type AllowanceResult } from "../lib/calc/allowance";
import { money } from "../lib/site";

/** One button, one year at a time. Works on any [data-jar] element (allowance page and the Kids hub). */
export function mountJar(root: HTMLElement, get: () => AllowanceInput) {
  const q = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector(s) as T;
  let year = 0, r: AllowanceResult = allowanceProject(get()), inp = get();

  function draw() {
    const n = r.years.length, cap = Math.max(1, r.jar) * 1.06;
    const y = year > 0 ? r.years[year - 1] : null;
    const putIn = y?.putIn ?? 0, grew = y?.grew ?? 0, jar = y?.jar ?? 0;
    q("[data-fill=in]").style.height = (putIn / cap * 100).toFixed(2) + "%";
    const gf = q("[data-fill=grew]");
    gf.style.height = (Math.max(0, grew) / cap * 100).toFixed(2) + "%";
    gf.classList.toggle("has", grew > 0.5);
    q("[data-age]").textContent = `Age ${inp.startAge + year}`;
    q("[data-yr]").textContent = year === 0 ? "Start" : `Year ${year} of ${n}`;
    q("[data-total]").textContent = money(jar);
    q("[data-in]").textContent = money(putIn);
    q("[data-grew]").textContent = money(grew);
    const msg = q("[data-msg]");
    msg.className = "om-jar-msg";
    if (year === 0) msg.textContent = `You save ${money(inp.weekly)} every week. Press the button to jump ahead one year.`;
    else if (year === n) {
      msg.classList.add("is-done");
      const last = r.crossoverYear === n - 1 ? ` In this last year alone, your money made ${money(y!.grewThisYear)}: more than the ${money(y!.putInThisYear)} you put in!` : "";
      msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>You're ${inp.startAge + n}! Your ${money(inp.weekly)} a week turned into ${money(jar)}. ${money(grew)} of that came from growth, not from you.${last}</span>`;
    } else if (r.crossoverYear === year - 1) {
      msg.classList.add("is-big");
      msg.innerHTML = `<span class="star" aria-hidden="true">★</span><span>Big moment! This year your money made ${money(y!.grewThisYear)}. That's more than the ${money(y!.putInThisYear)} you put in.</span>`;
    } else msg.textContent = `One year later: you put in ${money(y!.putInThisYear)} and your money made ${money(y!.grewThisYear)} all by itself.`;
    const step = q<HTMLButtonElement>("[data-step]");
    step.disabled = year >= n;
    step.textContent = year >= n ? "All grown up" : "Wait another year";
    q("[data-years]").innerHTML = r.years.map((_, i) => `<i class="${i < year ? (r.crossoverYear != null && i >= r.crossoverYear ? "big" : "done") : ""}"></i>`).join("");
  }
  q("[data-step]").addEventListener("click", () => { if (year < r.years.length) { year++; draw(); } });
  q("[data-reset]").addEventListener("click", () => { year = 0; draw(); });
  draw();
  return { refresh() { inp = get(); r = allowanceProject(inp); year = Math.min(year, r.years.length); draw(); } };
}
