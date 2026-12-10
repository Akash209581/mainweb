import { source } from "./registration-source";

function replaceOnce(text: string, original: string, replacement: string) {
  const at = text.indexOf(original);
  if (at < 0 || text.indexOf(original, at + original.length) >= 0)
    throw new Error("Registration price display source changed.");
  return text.slice(0, at) + replacement + text.slice(at + original.length);
}

// The display quote mirrors the server's integer-cent calculation. The saved
// registration and checkout endpoint remain authoritative for the actual charge.
const priceFunctions = `function targetCentsForSelection(){const registrationCents=Math.round((rates[selected].prices?.[currency]||0)*100);const roomCents=Math.round((roomRates[form.elements.room.value]?.[currency]||0)*100);return registrationCents+(hasStay()?nights()*Number(form.elements.rooms.value||0)*roomCents:0)}
function publishedCents(targetCents){if(!targetCents)return 0;const fixed={EUR:35,USD:30,GBP:20}[currency];return Math.ceil(((targetCents*100+fixed*118)*1000)/94808)}
`;

let script = replaceOnce(
  source.script,
  "function validateDates(){",
  priceFunctions + "function validateDates(){"
);
script = "let pricingReady=false;\n" + script;
script = replaceOnce(
  script,
  "money((rates[selected].prices?.[currency]||0)+lodging())",
  "money(publishedCents(targetCentsForSelection())/100)"
);
script = replaceOnce(
  script,
  "rows.forEach(([a,b])=>{let row=",
  "if(!rates[selected].quote&&!(selected==='accommodation'&&!nights())){const base=targetCentsForSelection(),final=publishedCents(base),allowance=final-base,tax=Math.round(allowance*18/118),processing=allowance-tax,fixed={EUR:35,USD:30,GBP:20}[currency];rows.push(['Base subtotal',money(base/100)],['Processing & rounding (4.4% + '+money(fixed/100)+')',money(processing/100)],['Tax allowance on processing (18%)',money(tax/100)])}rows.forEach(([a,b])=>{let row="
);
script = replaceOnce(
  script,
  "window.siteSettings?.registration.note||(rates[selected].quote?'Package quote required. Any accommodation subtotal is separate; no combined total is confirmed.':'Illustrative subtotal only. Taxes are not configured. Accommodation is subject to confirmation.')",
  "rates[selected].quote?'Package quote required. Any accommodation subtotal is separate; no combined total is confirmed.':'These estimated costs are included in the total. The 18% applies to processing costs, not conference admission. Accommodation is subject to confirmation.'"
);
script = replaceOnce(
  script,
  "el.append(price,note);",
  "const totalLabel=document.createElement('div');totalLabel.className='eyebrow';totalLabel.textContent=rates[selected].quote?'Quote required':'Final checkout total';el.append(totalLabel,price,note);"
);
script = script.replaceAll("['Registration',money(", "['Registration base',money(");
script = script.replaceAll("['Accommodation',nights()?money(", "['Accommodation base',nights()?money(");
script = script.replaceAll(" sample accommodation subtotal · ", " room subtotal before final price · ");
script = script.replaceAll("Sample accommodation subtotal", "Accommodation base subtotal");
script = replaceOnce(
  script,
  "document.getElementById('save-registration').onclick=async()=>{const b=",
  "document.getElementById('save-registration').onclick=async()=>{if(!pricingReady){showInfo('Pricing unavailable','Current prices could not be verified. Reload the page before continuing.');return;}const b="
);
script = replaceOnce(
  script,
  "if(typeof updateCurrency==='function')updateCurrency();const pill=",
  "if(typeof updateCurrency==='function')updateCurrency();pricingReady=true;const pill="
);

let markup = source.markup;
markup = replaceOnce(
  markup,
  "PRIVATE CONFERENCE PORTAL · Registrations can be saved · Sample fees · Payments disabled",
  "ICGIT 2026 registration · Review the final price before payment"
);
markup = replaceOnce(
  markup,
  "Sample prices in each currency · not live exchange rates",
  "Base category rates · final charge breakdown shown after selection"
);
markup = replaceOnce(markup, "Sample early-bird rates", "Base registration rates");
markup = markup.replaceAll(
  "Illustrative rate · tax not configured",
  "Base registration rate · full charge breakdown after selection"
);
markup = replaceOnce(
  markup,
  "Sample room rate · subject to availability",
  "Room rate before final checkout price · subject to availability"
);
markup = replaceOnce(
  markup,
  "Review your selected category and fee before proceeding. Final rates, taxes and deadlines require confirmation.",
  "Review the final payable price before continuing to checkout."
);

export const pricedRegistrationSource = { ...source, markup, script };
