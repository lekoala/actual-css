import { afterEach, expect, test } from "bun:test";
import { cleanupDOM, click, setupDOM } from "./helpers/dom.js";

let importId = 0;

async function loadValidation(html) {
  setupDOM(html);
  return import(`../src/js/validation.js?danger=${++importId}`);
}

function inputValue(input, value) {
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

afterEach(() => {
  cleanupDOM();
});

test("applyEnhancement wires validation on a form that is already connected", async () => {
  await loadValidation(`
    <form class="late">
      <div class="field">
        <input class="input" name="email" type="email" required
               aria-describedby="email-error" />
        <span class="field-error" id="email-error"></span>
      </div>
    </form>
  `);
  const { applyEnhancement } = await import("../src/js/enhance.js");
  const form = document.querySelector("form");

  applyEnhancement("validation", "form.late");
  form.requestSubmit();
  expect(form.querySelector("input").getAttribute("aria-invalid")).toBe("true");
});

test("an application-supplied .danger survives a validation invalid→valid cycle", async () => {
  await loadValidation(`
    <form data-enhance="validation">
      <div class="field">
        <input class="input" name="email" type="email" required
               aria-describedby="email-error" />
        <span class="field-error" id="email-error"></span>
      </div>
    </form>
  `);
  const form = document.querySelector("form");
  const field = form.querySelector(".field");
  const input = form.querySelector("input");

  field.classList.add("danger");

  form.requestSubmit();
  expect(input.getAttribute("aria-invalid")).toBe("true");

  input.value = "a@b.co";
  form.requestSubmit();
  expect(input.getAttribute("aria-invalid")).toBeNull();
  expect(field.classList.contains("danger")).toBe(true);
});

test("validation-owned .danger is removed once the field becomes valid", async () => {
  await loadValidation(`
    <form data-enhance="validation">
      <div class="field">
        <input class="input" name="email" type="email" required
               aria-describedby="email-error" />
        <span class="field-error" id="email-error"></span>
      </div>
    </form>
  `);
  const form = document.querySelector("form");
  const field = form.querySelector(".field");
  const input = form.querySelector("input");

  form.requestSubmit();
  expect(field.classList.contains("danger")).toBe(true);

  input.value = "a@b.co";
  form.requestSubmit();
  expect(field.classList.contains("danger")).toBe(false);
});

test("an application-supplied .danger is not removed by a blur-validated valid field", async () => {
  await loadValidation(`
    <form data-enhance="validation">
      <div class="field">
        <input class="input" name="email" type="email" required
               aria-describedby="email-error" />
        <span class="field-error" id="email-error"></span>
      </div>
    </form>
  `);
  const form = document.querySelector("form");
  const field = form.querySelector(".field");
  const input = form.querySelector("input");

  field.classList.add("danger");
  form.requestSubmit();
  expect(input.getAttribute("aria-invalid")).toBe("true");

  input.value = "a@b.co";
  click(input);
  input.dispatchEvent(new Event("focusout", { bubbles: true }));
  click(document.body);

  expect(input.getAttribute("aria-invalid")).toBeNull();
  expect(field.classList.contains("danger")).toBe(true);
});

test("picking a radio clears the whole required group, not only the picked radio", async () => {
  await loadValidation(`
    <form data-enhance="validation">
      <fieldset class="field">
        <input type="radio" name="stay" value="1" required aria-describedby="stay-error" />
        <input type="radio" name="stay" value="2" required aria-describedby="stay-error" />
        <input type="radio" name="stay" value="3" required aria-describedby="stay-error" />
        <span class="field-error" id="stay-error"></span>
      </fieldset>
    </form>
  `);
  const form = document.querySelector("form");
  const field = form.querySelector(".field");
  const radios = [...form.querySelectorAll('[name="stay"]')];

  form.requestSubmit();
  expect(radios.every((radio) => radio.getAttribute("aria-invalid") === "true")).toBe(true);

  radios[1].checked = true;
  radios[1].dispatchEvent(new Event("input", { bubbles: true }));

  expect(radios.some((radio) => radio.hasAttribute("aria-invalid"))).toBe(false);
  expect(field.classList.contains("danger")).toBe(false);
});

test("setErrors resolves collection property names and radio groups by field name", async () => {
  const { FormValidator } = await loadValidation(`
    <form data-enhance="validation">
      <input name="length" />
      <input type="radio" name="plan" value="monthly" />
      <input type="radio" name="plan" value="yearly" />
    </form>
  `);
  const form = document.querySelector("form");
  const length = form.querySelector('[name="length"]');
  const radios = [...form.querySelectorAll('[name="plan"]')];

  FormValidator.setErrors(form, {
    length: "Invalid length",
    plan: "Choose a plan",
  });

  expect(length.getAttribute("aria-invalid")).toBe("true");
  expect(radios.every((radio) => radio.getAttribute("aria-invalid") === "true")).toBe(true);
});

test("an empty described error shows the native message and clears on correction or reset", async () => {
  await loadValidation(`
    <form data-enhance="validation">
      <input type="email" required aria-describedby="email-help email-error">
      <span id="email-help">Your account address.</span>
      <span id="email-error" data-field-error></span>
    </form>
  `);
  const form = document.querySelector("form");
  const input = form.querySelector("input");
  const error = document.querySelector("#email-error");

  form.requestSubmit();
  expect(error.textContent).toBe(input.validationMessage);
  expect(error.textContent).not.toBe("");
  expect(document.querySelector("#email-help").textContent).toBe("Your account address.");

  inputValue(input, "a@b.co");
  expect(error.textContent).toBe("");
  expect(input.hasAttribute("aria-invalid")).toBe(false);

  inputValue(input, "");
  form.requestSubmit();
  form.reset();
  expect(error.textContent).toBe("");
  expect(input.hasAttribute("aria-invalid")).toBe(false);
  expect(form.classList.contains("was-validated")).toBe(false);
});

test("a valid control does not clear a shared error while another control is invalid", async () => {
  const { FormValidator } = await loadValidation(`
    <form data-enhance="validation">
      <input required aria-describedby="shared-error">
      <input type="email" aria-describedby="shared-error">
      <span class="field-error" id="shared-error"></span>
    </form>
  `);
  const form = document.querySelector("form");
  const [first, second] = form.querySelectorAll("input");
  const error = document.querySelector("#shared-error");

  form.requestSubmit();
  expect(first.getAttribute("aria-invalid")).toBe("true");
  expect(second.hasAttribute("aria-invalid")).toBe(false);
  expect(error.textContent).not.toBe("");
  expect(error.textContent).toBe(first.validationMessage);

  FormValidator.setFieldError(second, "This address is unavailable.");
  FormValidator.setFieldError(first, "");
  form.requestSubmit();
  expect(error.textContent).toBe("This address is unavailable.");
  FormValidator.clearFieldError(first);
  FormValidator.clearFieldError(second);
  form.requestSubmit();
  expect(error.textContent).toBe(first.validationMessage);
  inputValue(first, "A value");
  expect(error.textContent).toBe("");
});

test("clearing a linked field before enhancement does not cache another form's server error", async () => {
  const { FormValidator } = await loadValidation(`
    <form><input aria-invalid="true" aria-describedby="shared-error"></form>
    <form><input aria-describedby="shared-error"></form>
    <span data-field-error id="shared-error">Already taken.</span>
  `);
  const [first, second] = document.querySelectorAll("input");
  const error = document.querySelector("#shared-error");
  FormValidator.clearFieldError(second);
  expect(error.textContent).toBe("Already taken.");
  FormValidator.clearFieldError(first);
  expect(error.textContent).toBe("");
});

test("invalid controls can omit the validity property", async () => {
  await loadValidation(`
    <form data-enhance="validation">
      <input aria-describedby="error">
      <span class="field-error" id="error"></span>
    </form>
  `);
  const form = document.querySelector("form");
  const input = form.querySelector("input");
  Object.defineProperties(input, {
    validity: { value: undefined },
    checkValidity: { value: () => false },
    setCustomValidity: { value: () => {} },
    validationMessage: { value: "Invalid control." },
  });
  form.requestSubmit();
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(form.querySelector("#error").textContent).toBe("Invalid control.");
});

test("server API messages take precedence without replacing the author's fallback", async () => {
  const { FormValidator } = await loadValidation(`
    <form data-enhance="validation">
      <input name="email" type="email" required aria-describedby="email-error">
      <span class="field-error" id="email-error">Enter your email.</span>
    </form>
  `);
  const form = document.querySelector("form");
  const input = form.querySelector("input");
  const error = document.querySelector("#email-error");

  form.requestSubmit();
  expect(error.textContent).toBe("Enter your email.");
  FormValidator.setErrors(form, { email: "Address unavailable." });
  form.requestSubmit();
  expect(error.textContent).toBe("Address unavailable.");
  inputValue(input, "broken");
  expect(input.validity.typeMismatch).toBe(true);
  expect(error.textContent).toBe("Enter your email.");

  FormValidator.setFieldError(input, "Try a different address.");
  inputValue(input, "a@b.co");
  expect(error.textContent).toBe("Enter your email.");
  expect(input.validity.valid).toBe(true);
  expect(input.hasAttribute("aria-invalid")).toBe(false);

  FormValidator.setFieldError(input, "Already in use.");
  FormValidator.clearFieldError(input);
  expect(error.textContent).toBe("Enter your email.");
  expect(input.validity.customError).toBe(false);

  FormValidator.setFieldError(input, "Already in use.");
  form.reset();
  expect(error.textContent).toBe("Enter your email.");
  expect(input.hasAttribute("aria-invalid")).toBe(false);
});

test("hydrated server copy is not reused after a correction or a reset", async () => {
  await loadValidation(`
    <form data-enhance="validation">
      <input type="email" value="taken@example.com" required aria-invalid="true" aria-describedby="email-error">
      <span class="field-error" id="email-error">Already taken.</span>
      <input value="in use" aria-invalid="true" aria-describedby="other-error">
      <span class="field-error" id="other-error">Already in use.</span>
    </form>
  `);
  const form = document.querySelector("form");
  const input = form.querySelector("input");
  const error = document.querySelector("#email-error");

  form.requestSubmit();
  expect(error.textContent).toBe("Already taken.");
  inputValue(input, "broken");
  expect(error.textContent).toBe(input.validationMessage);
  expect(error.textContent).not.toBe("Already taken.");
  inputValue(input, "a@b.co");
  expect(error.textContent).toBe("");

  form.reset();
  expect(input.value).toBe("taken@example.com");
  expect(document.querySelector("#other-error").textContent).toBe("");
  expect(form.querySelector("[aria-invalid]")).toBeNull();
});

test("clearing a server-rendered error before enhancement does not keep its text", async () => {
  const { FormValidator } = await loadValidation(`
    <form>
      <input aria-invalid="true" aria-describedby="error">
      <span class="field-error" id="error">Already taken.</span>
    </form>
  `);
  FormValidator.clearFieldError(document.querySelector("input"));
  expect(document.querySelector("#error").textContent).toBe("");
});

test("a foreign custom error keeps its owner and message", async () => {
  await loadValidation(`
    <form data-enhance="validation">
      <input name="date" aria-describedby="date-error">
      <span class="field-error" id="date-error"></span>
    </form>
  `);
  const form = document.querySelector("form");
  const input = form.querySelector("input");
  const error = document.querySelector("#date-error");

  input.setCustomValidity("Choose a valid date.");
  input.setAttribute("aria-invalid", "true");
  inputValue(input, "31/02/1990");

  expect(input.validity.customError).toBe(true);
  expect(input.validationMessage).toBe("Choose a valid date.");
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(error.textContent).toBe("Choose a valid date.");

  form.requestSubmit();
  expect(input.validationMessage).toBe("Choose a valid date.");
  expect(error.textContent).toBe("Choose a valid date.");

  input.setCustomValidity("");
  input.removeAttribute("aria-invalid");
  inputValue(input, "1990-02-28");
  expect(input.validity.customError).toBe(false);
  expect(input.hasAttribute("aria-invalid")).toBe(false);
  expect(error.textContent).toBe("");
});

test("a reset clears feedback without clearing a foreign custom error", async () => {
  await loadValidation(`
    <form data-enhance="validation">
      <input name="date" aria-describedby="date-error">
      <span class="field-error" id="date-error"></span>
    </form>
  `);
  const form = document.querySelector("form");
  const input = form.querySelector("input");
  const error = document.querySelector("#date-error");

  input.setCustomValidity("Choose a valid date.");
  form.requestSubmit();
  expect(error.textContent).toBe("Choose a valid date.");

  form.reset();
  expect(input.validity.customError).toBe(true);
  expect(input.validationMessage).toBe("Choose a valid date.");
  expect(input.hasAttribute("aria-invalid")).toBe(false);
  expect(error.textContent).toBe("");

  form.requestSubmit();
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(error.textContent).toBe("Choose a valid date.");
});

test("clearing a server error survives a foreign error taking over", async () => {
  const { FormValidator } = await loadValidation(`
    <form data-enhance="validation">
      <input name="date" aria-describedby="date-error">
      <span class="field-error" id="date-error"></span>
    </form>
  `);
  const form = document.querySelector("form");
  const input = form.querySelector("input");
  let submitted = 0;
  form.addEventListener("submit", (event) => {
    if (!event.defaultPrevented) submitted++;
    event.preventDefault();
  });

  FormValidator.setFieldError(input, "Rejected by the server.");
  input.setCustomValidity("Choose a valid date.");
  FormValidator.clearFieldError(input);
  input.setCustomValidity("");
  input.removeAttribute("aria-invalid");

  form.requestSubmit();
  expect(submitted).toBe(1);
});

test("a foreign error can replace a validation-owned custom error", async () => {
  await loadValidation(`
    <form data-enhance="validation">
      <input name="code" value="abc" data-validation-rules="digits" aria-describedby="code-error">
      <span class="field-error" id="code-error"></span>
    </form>
  `);
  const form = document.querySelector("form");
  const input = form.querySelector("input");
  const error = document.querySelector("#code-error");

  form.requestSubmit();
  expect(input.validity.customError).toBe(true);
  expect(error.textContent).toBe("");

  input.setCustomValidity("Choose a valid date.");
  inputValue(input, "abcd");
  expect(input.validationMessage).toBe("Choose a valid date.");
  expect(error.textContent).toBe("Choose a valid date.");
});

test("custom rule identifiers do not become error messages", async () => {
  await loadValidation(`
    <form data-enhance="validation">
      <input value="abc" data-validation-rules="digits" aria-describedby="number-error">
      <span class="field-error" id="number-error"></span>
      <input value="abc" data-validation-rules="digits" aria-describedby="code-error">
      <span class="field-error" id="code-error">Use numbers only.</span>
    </form>
  `);
  const form = document.querySelector("form");
  const [number, code] = form.querySelectorAll("input");
  form.requestSubmit();
  expect(number.validity.customError).toBe(true);
  expect(number.validationMessage).not.toContain("digits");
  expect(document.querySelector("#number-error").textContent).toBe("");
  expect(code.validationMessage).toBe("Use numbers only.");
  expect(document.querySelector("#code-error").textContent).toBe("Use numbers only.");
});

test("same revalidates only eligible dependents in the source form and keeps server errors", async () => {
  const { FormValidator } = await loadValidation(`
    <form data-enhance="validation">
      <input type="password" id="password" value="first" required>
      <input type="password" id="confirm" data-validation-rules="same #password" required
             aria-describedby="confirm-error">
      <span class="field-error" id="confirm-error">Passwords must match.</span>
    </form>
    <form data-enhance="validation">
      <input type="password" value="elsewhere" data-validation-rules="same #password">
    </form>
  `);
  const form = document.querySelector("form");
  const password = document.querySelector("#password");
  const confirmation = document.querySelector("#confirm");
  const other = document.querySelector("form + form input");

  inputValue(password, "second");
  expect(confirmation.hasAttribute("aria-invalid")).toBe(false);
  expect(other.hasAttribute("aria-invalid")).toBe(false);
  inputValue(confirmation, "second");
  inputValue(password, "third");
  expect(confirmation.getAttribute("aria-invalid")).toBe("true");
  inputValue(password, "second");
  expect(confirmation.hasAttribute("aria-invalid")).toBe(false);

  FormValidator.setFieldError(confirmation, "Try a different password.");
  inputValue(password, "third");
  expect(confirmation.validationMessage).toBe("Try a different password.");
  expect(document.querySelector("#confirm-error").textContent).toBe("Try a different password.");

  form.reset();
  form.requestSubmit();
  confirmation.removeAttribute("aria-invalid");
  inputValue(password, "second");
  expect(confirmation.getAttribute("aria-invalid")).toBe("true");
});
