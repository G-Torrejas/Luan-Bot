(() => {
  "use strict";

  const alphabet = Array.from("ABCDEFGHIJKLMNÑOPQRSTUVWXYZ");
  const letterToCode = new Map();
  const codeToLetter = new Map();

  alphabet.forEach((letter, index) => {
    const number = index + 1;
    const code = number <= 9 ? `G${number}` : number <= 18 ? `GA${number - 9}` : `GAC${number - 18}`;
    letterToCode.set(letter, code);
    codeToLetter.set(code, letter);
  });

  const $ = (id) => document.getElementById(id);
  const plainInput = $("plainInput");
  const codeInput = $("codeInput");
  const codeOutput = $("codeOutput");
  const textOutput = $("textOutput");
  const status = $("status");

  function encodeText(value) {
    return Array.from(value.toLocaleUpperCase("es")).map(char => {
      if (letterToCode.has(char)) return letterToCode.get(char);
      if (char === " ") return " ";
      return char;
    }).join("");
  }

  function decodeCode(value) {
    // Los prefijos se leen de mayor a menor longitud: GAC, GA y G.
    // Los espacios y las barras separan palabras; los guiones son opcionales.
    const input = value.toLocaleUpperCase("es");
    let result = "";
    let i = 0;
    while (i < input.length) {
      if (/\s/.test(input[i]) || input[i] === "/") {
        if (result && !result.endsWith(" ")) result += " ";
        i++;
        continue;
      }
      if (input[i] === "-") {
        i++;
        continue;
      }
      const rest = input.slice(i);
      const match = rest.match(/^(GAC|GA|G)([1-9])/);
      if (match) {
        const code = match[1] + match[2];
        result += codeToLetter.get(code);
        i += match[0].length;
      } else {
        // Conserva signos y caracteres ajenos al código.
        result += input[i];
        i++;
      }
    }
    return result.trim();
  }

  function showStatus(message) {
    status.textContent = message;
    window.clearTimeout(showStatus.timer);
    showStatus.timer = window.setTimeout(() => { status.textContent = ""; }, 2600);
  }

  async function copyText(value, label) {
    if (!value) {
      showStatus("No hay contenido para copiar.");
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      showStatus(`${label} copiado.`);
    } catch {
      showStatus("No se pudo copiar automáticamente. Mantén pulsado el texto para copiarlo.");
    }
  }

  async function pasteInto(element) {
    try {
      element.value = await navigator.clipboard.readText();
      element.focus();
      showStatus("Texto pegado.");
    } catch {
      element.focus();
      showStatus("Tu navegador no permite pegar automáticamente. Mantén pulsado el campo y elige «Pegar».");
    }
  }

  $("encodeBtn").addEventListener("click", () => {
    codeOutput.textContent = encodeText(plainInput.value) || "Aquí aparecerá tu código";
    if (plainInput.value) codeInput.value = codeOutput.textContent;
  });
  $("decodeBtn").addEventListener("click", () => {
    const decoded = decodeCode(codeInput.value);
    textOutput.textContent = decoded || "Aquí aparecerá tu texto";
    if (codeInput.value) plainInput.value = decoded;
  });
  $("pastePlain").addEventListener("click", () => pasteInto(plainInput));
  $("pasteCode").addEventListener("click", () => pasteInto(codeInput));
  $("copyPlain").addEventListener("click", () => copyText(plainInput.value, "Texto"));
  $("copyCodeInput").addEventListener("click", () => copyText(codeInput.value, "Código"));
  $("copyCode").addEventListener("click", () => copyText(codeOutput.textContent.includes("Aquí aparecerá") ? "" : codeOutput.textContent, "Código"));
  $("copyText").addEventListener("click", () => copyText(textOutput.textContent.includes("Aquí aparecerá") ? "" : textOutput.textContent, "Texto"));
  $("clearPlain").addEventListener("click", () => { plainInput.value = ""; codeOutput.textContent = "Aquí aparecerá tu código"; });
  $("clearCode").addEventListener("click", () => { codeInput.value = ""; textOutput.textContent = "Aquí aparecerá tu texto"; });

  const grid = $("alphabetGrid");
  alphabet.forEach((letter, index) => {
    const code = letterToCode.get(letter);
    const group = index < 9 ? 1 : index < 18 ? 2 : 3;
    const card = document.createElement("div");
    card.className = `letter-card group-${group}`;
    card.innerHTML = `<strong></strong><code></code>`;
    card.querySelector("strong").textContent = letter;
    card.querySelector("code").textContent = code;
    grid.appendChild(card);
  });

  document.querySelectorAll(".tab").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(tab => tab.classList.toggle("active", tab === button));
      document.querySelectorAll(".view").forEach(view => view.classList.toggle("active", view.id === button.dataset.view));
    });
  });

  // Ejemplo inicial para que la herramienta se entienda al abrirla.
  codeOutput.textContent = encodeText("HOLA MUNDO");
  textOutput.textContent = "HOLA";
  codeInput.value = "G8GA6GA3G1";
})();
