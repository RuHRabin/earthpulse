// compare.js -- "Compare two magnitudes": how many times more energy one
// earthquake releases than another.
import { locale, t } from "./i18n.js";
import { magnitudeText } from "./utils.js";

let attached = false;

// Each whole step is 10 times the wave height and about 32 times the energy.
export function magnitudeRatio(a, b) {
  const step = Math.abs(a - b);
  return { energy: 10 ** (1.5 * step), waves: 10 ** step };
}

export function renderCompare() {
  const inputs = [document.getElementById("compare-a"), document.getElementById("compare-b")];
  if (!attached) {
    attached = true;
    inputs.forEach((input) => input.addEventListener("input", renderCompare));
  }

  const result = document.getElementById("compare-result");
  if (!inputs.every((input) => input.value !== "" && input.checkValidity())) {
    result.textContent = t("compare_invalid");
    return;
  }
  const [a, b] = inputs.map((input) => Number(input.value));
  const { energy, waves } = magnitudeRatio(a, b);
  result.innerHTML =
    a === b
      ? t("compare_same")
      : t("compare_result", {
          big: magnitudeText(Math.max(a, b)),
          small: magnitudeText(Math.min(a, b)),
          energy: approximate(energy),
          waves: approximate(waves),
        });
}

function approximate(value) {
  return value.toLocaleString(locale(), { maximumSignificantDigits: 2 });
}
