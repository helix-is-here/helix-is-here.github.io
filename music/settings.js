/* =========================
   Settings
   Builds setting controls from a description and saves them in the browser.
   Field types: checks, radio, select, range, toggle.
   ========================= */

function loadStored(key, fallback) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return saved && typeof saved === "object" ? saved : fallback;
  } catch {
    return fallback;
  }
}

function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable (private browsing etc.); it just won't persist
  }
}

// Defaults, overlaid with any saved values that are still valid
function readSettings(fields, saved = {}) {
  const values = {};
  fields.forEach(field => {
    const value = saved[field.id];
    const ids = field.options?.map(o => o.id);
    let valid;
    if (field.type === "checks") valid = Array.isArray(value);
    else if (field.type === "toggle") valid = typeof value === "boolean";
    else if (field.type === "range") valid = typeof value === "number" && value >= field.min && value <= field.max;
    else valid = ids.includes(value);

    if (!valid) values[field.id] = field.default;
    else values[field.id] = field.type === "checks" ? value.filter(id => ids.includes(id)) : value;
  });
  return values;
}

function labelled(input, text) {
  const label = document.createElement("label");
  label.append(input, document.createTextNode(text));
  return label;
}

function buildChecks(field, values, changed) {
  const wrapper = document.createElement("div");
  const groups = [...new Set(field.options.map(o => o.group || ""))];

  groups.forEach(group => {
    const options = field.options.filter(o => (o.group || "") === group);
    const inputs = options.map(option => {
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = values[field.id].includes(option.id);
      input.addEventListener("change", () => {
        const chosen = new Set(values[field.id]);
        chosen[input.checked ? "add" : "delete"](option.id);
        values[field.id] = field.options.map(o => o.id).filter(id => chosen.has(id));
        updateAll();
        changed(field.id);
      });
      return input;
    });

    let all = null;
    const updateAll = () => {
      if (!all) return;
      const count = inputs.filter(i => i.checked).length;
      all.checked = count === inputs.length;
      all.indeterminate = count > 0 && count < inputs.length;
    };

    if (group) {
      all = document.createElement("input");
      all.type = "checkbox";
      all.addEventListener("change", () => {
        const chosen = new Set(values[field.id]);
        inputs.forEach((input, i) => {
          input.checked = all.checked;
          chosen[all.checked ? "add" : "delete"](options[i].id);
        });
        values[field.id] = field.options.map(o => o.id).filter(id => chosen.has(id));
        changed(field.id);
      });
      const heading = labelled(all, group);
      heading.className = "check-group";
      wrapper.append(heading);
      updateAll();
    }

    const grid = document.createElement("div");
    grid.className = "check-grid";
    grid.append(...inputs.map((input, i) => labelled(input, options[i].label)));
    wrapper.append(grid);
  });
  return wrapper;
}

function buildField(field, values, changed) {
  if (field.type === "checks") return buildChecks(field, values, changed);

  if (field.type === "radio") {
    const wrapper = document.createElement("div");
    field.options.forEach(option => {
      const input = document.createElement("input");
      input.type = "radio";
      input.name = `setting-${field.id}`;
      input.checked = values[field.id] === option.id;
      input.addEventListener("change", () => {
        values[field.id] = option.id;
        changed(field.id);
      });
      wrapper.append(labelled(input, option.label));
    });
    return wrapper;
  }

  if (field.type === "toggle") {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = values[field.id];
    input.addEventListener("change", () => {
      values[field.id] = input.checked;
      changed(field.id);
    });
    return labelled(input, field.label);
  }

  const label = document.createElement("label");
  label.className = "setting-row";
  const name = document.createElement("span");
  name.textContent = field.label;

  if (field.type === "select") {
    const select = document.createElement("select");
    field.options.forEach(option => select.add(new Option(option.label, option.id)));
    select.value = values[field.id];
    select.addEventListener("change", () => {
      values[field.id] = select.value;
      changed(field.id);
    });
    label.append(name, select);
    return label;
  }

  const input = document.createElement("input");
  const display = document.createElement("span");
  display.className = "value-display";
  Object.assign(input, { type: "range", min: field.min, max: field.max, step: field.step || 1 });
  input.value = values[field.id];
  display.textContent = input.value;
  input.addEventListener("input", () => { display.textContent = input.value; });
  input.addEventListener("change", () => {
    values[field.id] = Number(input.value);
    changed(field.id);
  });
  label.append(name, input, display);
  return label;
}

// Fields sharing a legend go in the same box
function buildSettings(container, fields, values, changed) {
  container.innerHTML = "";
  let fieldset = null;
  let legend = null;
  fields.forEach(field => {
    if (!fieldset || field.legend !== legend) {
      legend = field.legend;
      fieldset = document.createElement("fieldset");
      const title = document.createElement("legend");
      title.textContent = legend;
      fieldset.append(title);
      container.append(fieldset);
    }
    fieldset.append(buildField(field, values, changed));
  });
}

/* ---------- Note names: shared by both music pages ---------- */

const NAMING_KEY = "music.naming.v1";

const NAMING_FIELDS = [
  {
    id: "labels", type: "radio", legend: "Note Names", default: "both",
    options: [
      { id: "both", label: "Solfège and numbers" },
      { id: "solfege", label: "Solfège only" },
      { id: "numbers", label: "Numbers only" }
    ]
  },
  {
    id: "minorSystem", type: "select", legend: "Note Names", label: "Minor keys", default: "do",
    options: [
      { id: "do", label: "Do-based (do re me)" },
      { id: "la", label: "La-based (la ti do)" }
    ]
  }
];

const naming = readSettings(NAMING_FIELDS, loadStored(NAMING_KEY, {}));
