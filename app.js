(() => {
  const read = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const write = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      window.mindfulCloud?.save(key, value);
    } catch {}
  };
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [
    ...root.querySelectorAll(selector),
  ];
  const savedProfile = read("haven-profile", {});
  if (savedProfile.name && window.mindfulCloud?.user)
    $$(".top-profile").forEach((link) => {
      const name = link.querySelector("span:nth-child(2)");
      if (name) name.textContent = savedProfile.name.split(" ")[0];
    });
  // Add the proposal's two distinct destinations to the shared navigation.
  $$('.side-nav[aria-label="Main navigation"]').forEach((nav) => {
    if (!nav.querySelector('[href="routine.html"]')) {
      nav.insertAdjacentHTML(
        "beforeend",
        '<a class="nav-link" href="routine.html"><span class="nav-icon">◷</span>Daily routine</a><a class="nav-link" href="guidance.html"><span class="nav-icon">✎</span>Guidance</a>',
      );
    }
    nav
      .querySelectorAll(".nav-link")
      .forEach((link) =>
        link.classList.toggle(
          "active",
          link.getAttribute("href") ===
            `${document.body.dataset.page === "home" ? "index" : document.body.dataset.page}.html`,
        ),
      );
  });
  const localDate = (date = new Date()) => {
    const adjusted = new Date(
      date.getTime() - date.getTimezoneOffset() * 60000,
    );
    return adjusted.toISOString().slice(0, 10);
  };
  const activityHistory = read("mindful-activities", {});
  const today = localDate();
  // Shared, editable goals shown on both the Routine and Home pages.
  const getGoals = () => read("mindful-goal-list", []);
  const renderGoalLists = () => {
    const goals = getGoals();
    ["routine-goals", "home-goals"].forEach((id) => {
      const list = $(`#${id}`);
      if (!list) return;
      list.replaceChildren();
      if (!goals.length) {
        const empty = document.createElement("p");
        empty.className = "goals-empty";
        empty.textContent =
          "Your goals will show up here. Add one when you’re ready.";
        list.append(empty);
        return;
      }
      goals.forEach((goal) => {
        const row = document.createElement("div");
        row.className = `goal-check-row${goal.doneDate === today ? " is-done" : ""}`;
        const check = document.createElement("button");
        check.type = "button";
        check.className = "goal-check";
        check.setAttribute("role", "checkbox");
        check.setAttribute(
          "aria-checked",
          goal.doneDate === today ? "true" : "false",
        );
        check.setAttribute(
          "aria-label",
          `${goal.doneDate === today ? "Uncheck" : "Check off"} ${goal.text}`,
        );
        check.textContent = goal.doneDate === today ? "✓" : "";
        check.addEventListener("click", () => {
          const latest = getGoals();
          const current = latest.find((item) => item.id === goal.id);
          if (!current) return;
          current.doneDate = current.doneDate === today ? "" : today;
          write("mindful-goal-list", latest);
          renderGoalLists();
        });
        const copy = document.createElement("span");
        copy.className = "goal-check-copy";
        copy.textContent = goal.text;
        const tag = document.createElement("small");
        tag.className = "goal-category-tag";
        tag.textContent = goal.category === "movement" ? "MOVEMENT" : "CARE";
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "goal-remove";
        remove.textContent = "×";
        remove.setAttribute("aria-label", `Remove goal: ${goal.text}`);
        remove.addEventListener("click", () => {
          write(
            "mindful-goal-list",
            getGoals().filter((item) => item.id !== goal.id),
          );
          renderGoalLists();
        });
        row.append(check, copy, tag, remove);
        list.append(row);
      });
    });
  };
  const goalForm = $("#goal-form");
  if (goalForm) {
    goalForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = $("#goal-input"),
        text = input.value.trim();
      if (!text) return;
      const goals = getGoals();
      goals.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text,
        category: $("#goal-category").value,
        doneDate: "",
      });
      write("mindful-goal-list", goals);
      input.value = "";
      renderGoalLists();
      $("#routine-goals").lastElementChild?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
      input.focus();
    });
    $$("[data-goal-suggestion]").forEach((button) =>
      button.addEventListener("click", () => {
        const input = $("#goal-input");
        input.value = button.dataset.goalSuggestion;
        $("#goal-category").value = button.dataset.category;
        input.focus();
      }),
    );
  }
  renderGoalLists();
  const homeDate = $("#today-date");
  if (homeDate)
    homeDate.textContent = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    })
      .format(new Date())
      .toUpperCase();

  // Activity library: filter by the kind of support the visitor wants.
  const activityFilters = $$(".filter-chip[data-filter]");
  activityFilters.forEach((button) =>
    button.addEventListener("click", () => {
      activityFilters.forEach((item) =>
        item.classList.toggle("active", item === button),
      );
      $$(".activity-tile").forEach((tile) => {
        tile.hidden =
          button.dataset.filter !== "all" &&
          tile.dataset.kind !== button.dataset.filter;
      });
    }),
  );
  const modal = $("#activity-modal");
  if (modal) {
    let activeActivity = "";
    let breathTimer = null,
      sensesTimer = null,
      mindfulTimer = null,
      stretchTimer = null,
      bodyResetTimer = null;
    let breathSession = null,
      sensesSession = null,
      noteSession = null,
      mindfulSession = null,
      gratitudeSession = null,
      bubbleSession = null,
      stretchSession = null,
      bodyResetSession = null;
    let voiceEnabled = read("mindful-voice", true);
    const speakCalm = (text) => {
      if (!voiceEnabled || !("speechSynthesis" in window)) return;
      speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = 0.74;
      utterance.pitch = 0.92;
      utterance.volume = 0.78;
      const voices = speechSynthesis.getVoices();
      const calm =
        voices.find(
          (v) =>
            /samantha|ava|karen|serena|victoria|fiona|moira|tessa|susan|jenny|aria/i.test(
              v.name,
            ) && /^en/i.test(v.lang),
        ) || voices.find((v) => /^en/i.test(v.lang));
      if (calm) utterance.voice = calm;
      speechSynthesis.speak(utterance);
    };
    const setVoiceEnabled = (enabled) => {
      voiceEnabled = enabled;
      write("mindful-voice", enabled);
      ["breath", "senses", "stretch", "body-reset"].forEach((name) => {
        const button = $(`#${name}-voice-toggle`);
        if (button) {
          button.textContent = `Voice guidance: ${voiceEnabled ? "on" : "off"}`;
          button.setAttribute("aria-pressed", String(voiceEnabled));
        }
      });
      if (!enabled && "speechSynthesis" in window) speechSynthesis.cancel();
    };
    const activityId = (title) =>
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    const escapeHtml = (value) =>
      String(value).replace(
        /[&<>"']/g,
        (char) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[char],
      );
    const updateActivityButtons = () =>
      $$(".activity-start").forEach((button) => {
        const key = activityId(button.dataset.activity);
        const status = activityHistory[key];
        button.innerHTML = status?.completed
          ? "✓ Completed · Repeat <span>↻</span>"
          : status?.started
            ? "Resume practice <span>→</span>"
            : "Start this practice <span>→</span>";
        button.classList.toggle("activity-complete", !!status?.completed);
      });
    const clearBreathTimer = () => {
      if (breathTimer) clearInterval(breathTimer);
      breathTimer = null;
    };
    const clearSensesTimer = () => {
      if (sensesTimer) clearInterval(sensesTimer);
      sensesTimer = null;
    };
    const clearMindfulTimer = () => {
      if (mindfulTimer) clearInterval(mindfulTimer);
      mindfulTimer = null;
    };
    const clearStretchTimer = () => {
      if (stretchTimer) clearInterval(stretchTimer);
      stretchTimer = null;
    };
    const clearBodyResetTimer = () => {
      if (bodyResetTimer) clearInterval(bodyResetTimer);
      bodyResetTimer = null;
    };
    const saveNoteDraft = () => {
      if (!noteSession) return;
      noteSession.draft = $("#kind-note-input").value;
      $("#kind-note-count").textContent =
        `${noteSession.draft.length} / 1200 · Saved as a draft`;
      saveFlow(activeActivity, noteSession);
    };
    const mindfulPrompts = {
      look: [
        "Look closely",
        "Let your eyes rest on one small detail.",
        "Notice color, shape, edges, light, or shadow. There is no need to name it.",
      ],
      listen: [
        "Listen",
        "Let one sound come into focus.",
        "Notice its rhythm, volume, or how it changes. You can include quiet, too.",
      ],
      feel: [
        "Feel a sensation",
        "Notice one place your body meets its surroundings.",
        "Feel the chair beneath you, your feet on the floor, or the temperature of the air.",
      ],
    };
    const renderMindful = () => {
      $("#mindful-setup").hidden = !!mindfulSession.choice;
      $("#mindful-observe").hidden =
        !mindfulSession.choice || mindfulSession.finished;
      $("#mindful-reflect").hidden = !mindfulSession.finished;
      if (!mindfulSession.choice || mindfulSession.finished) return;
      const prompt = mindfulPrompts[mindfulSession.choice];
      $("#mindful-focus-label").textContent = prompt[0].toUpperCase();
      $("#mindful-focus-mark").textContent =
        mindfulSession.choice === "look"
          ? "◉"
          : mindfulSession.choice === "listen"
            ? "♫"
            : "〰";
      $("#mindful-prompt").textContent = prompt[1];
      $("#mindful-hint").textContent = prompt[2];
      $("#mindful-seconds").textContent = mindfulSession.secondsLeft;
      $("#mindful-ring").style.setProperty(
        "--timer-progress",
        `${(mindfulSession.secondsLeft / 25) * 360}deg`,
      );
      $("#mindful-track").style.width =
        `${((25 - mindfulSession.secondsLeft) / 25) * 100}%`;
      $("#mindful-pause").textContent = mindfulSession.running
        ? "Pause"
        : "Resume";
    };
    const finishMindful = () => {
      clearMindfulTimer();
      mindfulSession.running = false;
      mindfulSession.finished = true;
      renderMindful();
      saveFlow(activeActivity, mindfulSession);
    };
    const startMindfulTimer = () => {
      clearMindfulTimer();
      mindfulSession.running = true;
      renderMindful();
      saveFlow(activeActivity, mindfulSession);
      mindfulTimer = setInterval(() => {
        mindfulSession.secondsLeft = Math.max(
          0,
          mindfulSession.secondsLeft - 1,
        );
        if (!mindfulSession.secondsLeft) finishMindful();
        else {
          renderMindful();
          saveFlow(activeActivity, mindfulSession);
        }
      }, 1000);
    };
    const gratitudeRender = () => {
      const done = gratitudeSession.finished;
      $("#gratitude-entry").hidden = done;
      $("#gratitude-complete").hidden = !done;
      if (done) {
        $("#good-thing-summary").innerHTML = gratitudeSession.items
          .map(
            (item, i) =>
              `<li><span>${i + 1}</span>${item ? escapeHtml(item) : "<em>A moment left open</em>"}</li>`,
          )
          .join("");
        return;
      }
      const i = gratitudeSession.stepIndex;
      $("#good-thing-count").textContent =
        `${String(i + 1).padStart(2, "0")} / 03`;
      $("#good-thing-prompt").textContent = [
        "One thing I’m glad was part of today…",
        "Another small thing that felt good…",
        "One more thing I want to remember…",
      ][i];
      $("#good-thing-input").value = gratitudeSession.items[i] || "";
      $("#good-thing-back").hidden = i === 0;
      $("#good-thing-next").textContent =
        i === 2 ? "Review moments" : "Next moment →";
    };
    const bubbleWords = [
      "breathe",
      "pause",
      "kindness",
      "rest",
      "one moment",
      "soften",
      "enough",
      "here",
      "gentle",
      "steady",
      "hope",
      "begin",
    ];
    const renderBubbles = (arrivingId = null) => {
      const field = $("#bubble-field");
      field.innerHTML = "";
      $("#bubble-score").textContent = `${bubbleSession.popped} / 12`;
      $("#bubble-track").style.width = `${(bubbleSession.popped / 12) * 100}%`;
      bubbleSession.bubbles.forEach((b) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = `play-bubble${b.id === arrivingId ? " arriving" : ""}`;
        button.textContent = b.word;
        button.style.left = `${b.x}%`;
        button.style.top = `${b.y}%`;
        button.style.setProperty("--float-delay", `${b.delay}s`);
        button.setAttribute("aria-label", `Pop ${b.word} bubble`);
        button.addEventListener("click", () => {
          button.disabled = true;
          button.classList.add("popping");
          button.addEventListener(
            "animationend",
            () => {
              bubbleSession.popped++;
              bubbleSession.bubbles = bubbleSession.bubbles.filter(
                (item) => item.id !== b.id,
              );
              let arrivingId = null;
              if (bubbleSession.popped < 12) {
                addBubble();
                arrivingId = bubbleSession.bubbles.at(-1)?.id ?? null;
              }
              if (bubbleSession.popped >= 12) {
                $("#bubble-game-running").hidden = true;
                $("#bubble-game-complete").hidden = false;
              } else renderBubbles(arrivingId);
              saveFlow(activeActivity, bubbleSession);
            },
            { once: true },
          );
        });
        field.append(button);
      });
    };
    const addBubble = () => {
      const i = bubbleSession.nextId++;
      bubbleSession.bubbles.push({
        id: i,
        word: bubbleWords[i % bubbleWords.length],
        x: 8 + ((i * 31) % 76),
        y: 9 + ((i * 23) % 68),
        delay: (i % 5) * -0.45,
      });
    };
    const stretchSteps = [
      [
        "Settle in",
        "Let your hands rest. Feel the support of the chair and take an easy breath.",
        "☼",
      ],
      [
        "Soften your shoulders",
        "If it feels comfortable, let your shoulders lower gently. Keep your breath easy.",
        "〰",
      ],
      [
        "Easy shoulder rolls",
        "Slowly roll your shoulders back once or twice, only as far as feels good.",
        "↻",
      ],
      [
        "Reach and release",
        "If comfortable, lift your hands a little or reach forward. Then let your arms rest.",
        "↗",
      ],
      [
        "Gentle side stretch",
        "Keep both sides of your seat supported. Lean just a little to one side, then return and switch if comfortable.",
        "↔",
      ],
      [
        "Rest and breathe",
        "Let your body be still. Notice how you feel, without needing to change anything.",
        "✳",
      ],
    ];
    const bodyResetSteps = [
      [
        "Let your shoulders soften",
        "Let your hands rest. Slowly roll your shoulders back once or twice, then let them be still. Keep the movement small and comfortable.",
        "〰",
      ],
      [
        "Reach and breathe",
        "If it feels good, lift your arms a little or reach forward. Stay where you feel comfortable and take a couple of easy breaths.",
        "↗",
      ],
      [
        "Release and notice",
        "Lower your arms and let your hands rest. Notice how your shoulders and back feel. There is nothing else you need to do.",
        "✳",
      ],
    ];
    const renderBodyReset = () => {
      const [title, cue, mark] = bodyResetSteps[bodyResetSession.stepIndex];
      $("#body-reset-setup").hidden = !!bodyResetSession.begun;
      $("#body-reset-running").hidden =
        !bodyResetSession.begun || bodyResetSession.finished;
      $("#body-reset-complete").hidden = !bodyResetSession.finished;
      $("#body-reset-step-label").textContent =
        `STEP ${bodyResetSession.stepIndex + 1} OF ${bodyResetSteps.length}`;
      $("#body-reset-step-mark").textContent = mark;
      $("#body-reset-step-title").textContent = title;
      $("#body-reset-step-cue").textContent = cue;
      $("#body-reset-seconds").textContent = bodyResetSession.secondsLeft;
      $("#body-reset-ring").style.setProperty(
        "--timer-progress",
        `${(bodyResetSession.secondsLeft / 20) * 360}deg`,
      );
      $("#body-reset-track").style.width =
        `${((bodyResetSession.stepIndex + (20 - bodyResetSession.secondsLeft) / 20) / bodyResetSteps.length) * 100}%`;
      $("#body-reset-pause").textContent = bodyResetSession.running
        ? "Pause"
        : "Resume";
      $("#body-reset-back").disabled = bodyResetSession.stepIndex === 0;
      $("#body-reset-next").innerHTML =
        bodyResetSession.stepIndex === bodyResetSteps.length - 1
          ? "Finish <span>✓</span>"
          : "Next step <span>→</span>";
    };
    const speakBodyReset = () => {
      if (!voiceEnabled) return;
      const [title, cue] = bodyResetSteps[bodyResetSession.stepIndex];
      speakCalm(`${title}. ${cue}`);
    };
    const finishBodyReset = () => {
      clearBodyResetTimer();
      if ("speechSynthesis" in window) speechSynthesis.cancel();
      bodyResetSession.running = false;
      bodyResetSession.finished = true;
      renderBodyReset();
      saveFlow(activeActivity, bodyResetSession);
    };
    const startBodyResetTimer = (say = true) => {
      clearBodyResetTimer();
      bodyResetSession.running = true;
      renderBodyReset();
      if (say) speakBodyReset();
      saveFlow(activeActivity, bodyResetSession);
      bodyResetTimer = setInterval(() => {
        bodyResetSession.secondsLeft = Math.max(
          0,
          bodyResetSession.secondsLeft - 1,
        );
        if (!bodyResetSession.secondsLeft) {
          if (bodyResetSession.stepIndex === bodyResetSteps.length - 1) {
            finishBodyReset();
            return;
          }
          bodyResetSession.stepIndex++;
          bodyResetSession.secondsLeft = 20;
          renderBodyReset();
          speakBodyReset();
        } else renderBodyReset();
        saveFlow(activeActivity, bodyResetSession);
      }, 1000);
    };
    const speakStretch = () => {
      if (!voiceEnabled) return;
      if (!("speechSynthesis" in window)) {
        $("#stretch-voice-status").textContent =
          "You can follow the written cue at your own pace.";
        return;
      }
      speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(
        stretchSteps[stretchSession.stepIndex][1],
      );
      utterance.lang = "en-US";
      utterance.rate = 0.72;
      utterance.pitch = 0.94;
      utterance.volume = 0.78;
      const voices = speechSynthesis.getVoices();
      const calm =
        voices.find(
          (v) =>
            /samantha|ava|karen|serena|victoria|fiona|moira|tessa|susan|jenny|aria/i.test(
              v.name,
            ) && /^en/i.test(v.lang),
        ) || voices.find((v) => /^en/i.test(v.lang));
      if (calm) utterance.voice = calm;
      $("#stretch-voice-status").textContent = calm
        ? `Calm spoken cue · ${calm.name}`
        : "Calm spoken cue";
      speechSynthesis.speak(utterance);
    };
    const renderStretch = () => {
      const [title, cue, mark] = stretchSteps[stretchSession.stepIndex];
      $("#stretch-step-label").textContent =
        `STEP ${stretchSession.stepIndex + 1} OF ${stretchSteps.length}`;
      $("#stretch-step-mark").textContent = mark;
      $("#stretch-step-title").textContent = title;
      $("#stretch-step-cue").textContent = cue;
      $("#stretch-seconds").textContent = stretchSession.secondsLeft;
      $("#stretch-ring").style.setProperty(
        "--timer-progress",
        `${(stretchSession.secondsLeft / 25) * 360}deg`,
      );
      $("#stretch-track").style.width =
        `${((stretchSession.stepIndex + (25 - stretchSession.secondsLeft) / 25) / stretchSteps.length) * 100}%`;
      $("#stretch-pause").textContent = stretchSession.running
        ? "Pause"
        : "Resume";
      $("#stretch-back").disabled = stretchSession.stepIndex === 0;
      $("#stretch-next").innerHTML =
        stretchSession.stepIndex === stretchSteps.length - 1
          ? "Finish <span>✓</span>"
          : "Next <span>→</span>";
    };
    const finishStretch = () => {
      clearStretchTimer();
      if ("speechSynthesis" in window) speechSynthesis.cancel();
      stretchSession.running = false;
      stretchSession.finished = true;
      $("#stretch-running").hidden = true;
      $("#stretch-setup").hidden = true;
      $("#stretch-complete").hidden = false;
      saveFlow(activeActivity, stretchSession);
    };
    const startStretchTimer = (say = true) => {
      clearStretchTimer();
      stretchSession.running = true;
      renderStretch();
      if (say) speakStretch();
      saveFlow(activeActivity, stretchSession);
      stretchTimer = setInterval(() => {
        stretchSession.secondsLeft = Math.max(
          0,
          stretchSession.secondsLeft - 1,
        );
        if (!stretchSession.secondsLeft) {
          if (stretchSession.stepIndex === stretchSteps.length - 1) {
            finishStretch();
            return;
          }
          stretchSession.stepIndex++;
          stretchSession.secondsLeft = 25;
          renderStretch();
          speakStretch();
        } else renderStretch();
        saveFlow(activeActivity, stretchSession);
      }, 1000);
    };
    const saveFlow = (id, flow) => {
      activityHistory[id] = {
        ...(activityHistory[id] || {}),
        started: true,
        flow,
      };
      write("mindful-activities", activityHistory);
      updateActivityButtons();
    };
    const completeFlow = (id, flow) => {
      const previous = activityHistory[id] || {};
      activityHistory[id] = {
        ...previous,
        started: true,
        completed: true,
        completedAt: today,
        completedCount: (previous.completedCount || 0) + 1,
        flow: { ...flow, running: false, completed: true },
      };
      write("mindful-activities", activityHistory);
      updateActivityButtons();
    };
    const closeModal = () => {
      clearBreathTimer();
      clearSensesTimer();
      clearMindfulTimer();
      clearStretchTimer();
      clearBodyResetTimer();
      if (activeActivity === "bubble-breathing" && breathSession) {
        breathSession.running = false;
        saveFlow(activeActivity, breathSession);
      }
      if (activeActivity === "5-4-3-2-1-senses" && sensesSession) {
        sensesSession.running = false;
        saveFlow(activeActivity, sensesSession);
      }
      if (activeActivity === "a-kind-note-to-yourself" && noteSession) {
        noteSession.draft = $("#kind-note-input").value;
        saveFlow(activeActivity, noteSession);
      }
      if (activeActivity === "mindful-moment" && mindfulSession) {
        mindfulSession.running = false;
        saveFlow(activeActivity, mindfulSession);
      }
      if (activeActivity === "three-good-things" && gratitudeSession) {
        gratitudeSession.items[gratitudeSession.stepIndex] =
          $("#good-thing-input").value;
        saveFlow(activeActivity, gratitudeSession);
      }
      if (activeActivity === "bubble-burst" && bubbleSession)
        saveFlow(activeActivity, bubbleSession);
      if (activeActivity === "seated-stretch" && stretchSession) {
        stretchSession.running = false;
        saveFlow(activeActivity, stretchSession);
      }
      if (activeActivity === "gentle-body-reset" && bodyResetSession) {
        bodyResetSession.running = false;
        saveFlow(activeActivity, bodyResetSession);
      }
      if ("speechSynthesis" in window) speechSynthesis.cancel();
      modal.hidden = true;
      document.body.style.overflow = "";
    };
    const showPanel = (panel) => {
      $(".modal-generic").hidden = panel !== "generic";
      $("#breath-panel").hidden = panel !== "breath";
      $("#senses-panel").hidden = panel !== "senses";
      [
        "note",
        "mindful",
        "gratitude",
        "bubble-game",
        "stretch",
        "body-reset",
      ].forEach((name) => {
          const el = $(`#${name}-panel`);
          if (el) el.hidden = panel !== name;
        });
      modal
        .querySelector(".modal-card")
        .classList.toggle("guided-modal", panel !== "generic");
      modal
        .querySelector(".modal-card")
        .classList.toggle("bubble-game-modal", panel === "bubble-game");
    };
    const breathPhases = ["Inhale", "Hold", "Exhale"];
    const renderBreath = () => {
      const setup = $("#breath-setup"),
        running = $("#breath-running"),
        done = $("#breath-complete");
      setup.hidden = !!breathSession.begun;
      running.hidden = !breathSession.begun;
      done.hidden = true;
      $$(".duration-choice").forEach((button) =>
        button.classList.toggle(
          "selected",
          Number(button.dataset.minutes) === breathSession.minutes,
        ),
      );
      $("#breath-estimate").textContent =
        `About ${breathSession.minutes * 5} gentle breaths`;
      if (!breathSession.begun) return;
      const phase = breathPhases[breathSession.phaseIndex];
      $("#breath-word").textContent = phase;
      $("#breath-seconds").textContent = breathSession.secondsLeft;
      $("#breath-cycle-label").textContent =
        `Breath ${Math.min(breathSession.cyclesCompleted + 1, breathSession.minutes * 5)} of ${breathSession.minutes * 5}`;
      $("#breath-track").style.width =
        `${Math.min(100, (breathSession.cyclesCompleted / (breathSession.minutes * 5)) * 100)}%`;
      $("#breath-pause").textContent = breathSession.running
        ? "Pause"
        : "Resume";
      const orb = $("#breath-orb");
      orb.classList.remove("phase-inhale", "phase-hold", "phase-exhale");
      orb.classList.add(`phase-${phase.toLowerCase()}`);
    };
    const finishBreathing = () => {
      clearBreathTimer();
      breathSession.running = false;
      breathSession.finished = true;
      saveFlow(activeActivity, breathSession);
      $("#breath-running").hidden = true;
      $("#breath-setup").hidden = true;
      $("#breath-complete").hidden = false;
      $("#breath-finished-copy").textContent =
        `You followed the bubble for ${breathSession.cyclesCompleted} ${breathSession.cyclesCompleted === 1 ? "breath" : "breaths"}.`;
    };
    const startBreathingTimer = () => {
      clearBreathTimer();
      breathSession.running = true;
      renderBreath();
      saveFlow(activeActivity, breathSession);
      speakCalm(
        `${breathPhases[breathSession.phaseIndex]}. Let the bubble guide you. Breathe gently, in your own comfortable way.`,
      );
      breathTimer = setInterval(() => {
        breathSession.secondsLeft--;
        if (breathSession.secondsLeft <= 0) {
          breathSession.phaseIndex++;
          if (breathSession.phaseIndex >= breathPhases.length) {
            breathSession.phaseIndex = 0;
            breathSession.cyclesCompleted++;
            if (breathSession.cyclesCompleted >= breathSession.minutes * 5) {
              breathSession.cyclesCompleted = breathSession.minutes * 5;
              finishBreathing();
              saveFlow(activeActivity, breathSession);
              return;
            }
          }
          breathSession.secondsLeft = 4;
          speakCalm(`${breathPhases[breathSession.phaseIndex]}.`);
        }
        renderBreath();
        saveFlow(activeActivity, breathSession);
      }, 1000);
    };
    const sensesSlides = [
      {
        count: 5,
        sense: "feel",
        seconds: 25,
        prompt: "Notice five things you can feel.",
        hint: "Feel the chair beneath you, your feet on the floor, or the air on your skin.",
      },
      {
        count: 4,
        sense: "see",
        seconds: 20,
        prompt: "Now, notice four things you can see.",
        hint: "Let your eyes rest on colors, shapes, or small details around you.",
      },
      {
        count: 3,
        sense: "hear",
        seconds: 20,
        prompt: "Notice three things you can hear.",
        hint: "Listen for sounds nearby, then notice any sounds farther away.",
      },
      {
        count: 2,
        sense: "smell",
        seconds: 15,
        prompt: "Now, notice two things you can smell.",
        hint: "Notice a scent in the air, or simply the quality of the air around you.",
      },
      {
        count: 1,
        sense: "taste",
        seconds: 10,
        prompt: "Lastly, notice one thing you can taste.",
        hint: "Notice any taste in your mouth, or take a small sip of water if you have it.",
      },
    ];
    const renderSenses = () => {
      const slide = sensesSlides[sensesSession.stepIndex];
      if (!slide) return;
      $("#senses-step-label").textContent =
        `STEP ${sensesSession.stepIndex + 1} OF ${sensesSlides.length}`;
      $("#senses-number").textContent = slide.count;
      $("#senses-prompt").textContent = slide.prompt;
      $("#senses-hint").textContent = slide.hint;
      $("#senses-seconds").textContent = sensesSession.secondsLeft;
      $("#senses-ring").style.setProperty(
        "--timer-progress",
        `${(sensesSession.secondsLeft / slide.seconds) * 360}deg`,
      );
      $("#senses-track").style.width =
        `${(sensesSession.stepIndex / sensesSlides.length) * 100 + ((slide.seconds - sensesSession.secondsLeft) / slide.seconds / sensesSlides.length) * 100}%`;
      $("#senses-pause").textContent = sensesSession.running
        ? "Pause"
        : "Resume";
      $("#senses-next").innerHTML =
        sensesSession.stepIndex === sensesSlides.length - 1
          ? "Finish <span>✓</span>"
          : "Next <span>→</span>";
    };
    const finishSenses = () => {
      clearSensesTimer();
      sensesSession.running = false;
      sensesSession.finished = true;
      saveFlow(activeActivity, sensesSession);
      $("#senses-running").hidden = true;
      $("#senses-setup").hidden = true;
      $("#senses-complete").hidden = false;
    };
    const advanceSenses = () => {
      sensesSession.stepIndex++;
      if (sensesSession.stepIndex >= sensesSlides.length) {
        sensesSession.stepIndex = sensesSlides.length;
        finishSenses();
        return;
      }
      sensesSession.secondsLeft = sensesSlides[sensesSession.stepIndex].seconds;
      renderSenses();
      saveFlow(activeActivity, sensesSession);
      if (sensesSession.running)
        speakCalm(sensesSlides[sensesSession.stepIndex].prompt);
    };
    const startSensesTimer = () => {
      clearSensesTimer();
      sensesSession.running = true;
      renderSenses();
      saveFlow(activeActivity, sensesSession);
      speakCalm(
        `${sensesSlides[sensesSession.stepIndex].prompt} Take your time. There is no need to rush.`,
      );
      sensesTimer = setInterval(() => {
        sensesSession.secondsLeft--;
        if (sensesSession.secondsLeft <= 0) {
          advanceSenses();
          if (sensesSession.stepIndex >= sensesSlides.length) return;
        }
        renderSenses();
        saveFlow(activeActivity, sensesSession);
      }, 1000);
    };
    updateActivityButtons();
    $$(".activity-start").forEach((button) =>
      button.addEventListener("click", () => {
        activeActivity = activityId(button.dataset.activity);
        let record = activityHistory[activeActivity] || {
          title: button.dataset.activity,
          started: true,
          completed: false,
        };
        if (record.completed)
          record = { ...record, completed: false, flow: null };
        activityHistory[activeActivity] = record;
        record.started = true;
        write("mindful-activities", activityHistory);
        updateActivityButtons();
        $("#modal-title").textContent = button.dataset.activity;
        $(".modal-instruction").textContent = button.dataset.instruction;
        $(".modal-progress span").style.width = "0";
        setVoiceEnabled(voiceEnabled);
        const game = $(".activity-game"),
          voice = $(".voice-cue");
        game.hidden = true;
        game.innerHTML = "";
        voice.hidden = button.dataset.activity !== "Gentle body reset";
        if (button.dataset.kindActivity === "breath") {
          showPanel("breath");
          breathSession = record.flow || {
            minutes: 2,
            cyclesCompleted: 0,
            phaseIndex: 0,
            secondsLeft: 4,
            begun: false,
            running: false,
          };
          breathSession.running = false;
          renderBreath();
          $("#breath-start").textContent = breathSession.begun
            ? "Resume breathing →"
            : "Begin breathing →";
          if (
            breathSession.finished ||
            breathSession.cyclesCompleted >= breathSession.minutes * 5
          ) {
            breathSession.finished = true;
            $("#breath-setup").hidden = true;
            $("#breath-running").hidden = true;
            $("#breath-complete").hidden = false;
            $("#breath-finished-copy").textContent =
              `You followed the bubble for ${breathSession.cyclesCompleted} ${breathSession.cyclesCompleted === 1 ? "breath" : "breaths"}.`;
          }
        } else if (button.dataset.kindActivity === "senses") {
          showPanel("senses");
          sensesSession = record.flow || {
            stepIndex: 0,
            secondsLeft: sensesSlides[0].seconds,
            begun: false,
            running: false,
          };
          sensesSession.running = false;
          $("#senses-setup").hidden = sensesSession.begun;
          $("#senses-running").hidden = !sensesSession.begun;
          $("#senses-complete").hidden = true;
          if (
            sensesSession.finished ||
            sensesSession.stepIndex >= sensesSlides.length
          ) {
            sensesSession.finished = true;
            $("#senses-setup").hidden = true;
            $("#senses-running").hidden = true;
            $("#senses-complete").hidden = false;
          } else if (sensesSession.begun) renderSenses();
          $("#senses-start").textContent = sensesSession.begun
            ? "Resume practice →"
            : "Begin the practice →";
        } else if (button.dataset.kindActivity === "note") {
          showPanel("note");
          noteSession = record.flow || { draft: "" };
          $("#kind-note-input").value = noteSession.draft || "";
          $("#kind-note-count").textContent =
            `${$("#kind-note-input").value.length} / 1200 · Saved as a draft`;
        } else if (button.dataset.kindActivity === "mindful") {
          showPanel("mindful");
          mindfulSession = record.flow || {
            choice: "",
            secondsLeft: 25,
            running: false,
            finished: false,
            reflection: "",
          };
          mindfulSession.running = false;
          renderMindful();
        } else if (button.dataset.kindActivity === "gratitude") {
          showPanel("gratitude");
          gratitudeSession = record.flow || {
            stepIndex: 0,
            items: ["", "", ""],
            finished: false,
          };
          gratitudeRender();
        } else if (button.dataset.kindActivity === "bubble-game") {
          showPanel("bubble-game");
          bubbleSession = record.flow || {
            popped: 0,
            nextId: 0,
            bubbles: [],
            finished: false,
          };
          bubbleSession.bubbles ||= [];
          while (
            bubbleSession.bubbles.length <
              Math.min(8, 12 - bubbleSession.popped) &&
            bubbleSession.popped < 12
          )
            addBubble();
          $("#bubble-game-running").hidden = bubbleSession.popped >= 12;
          $("#bubble-game-complete").hidden = bubbleSession.popped < 12;
          renderBubbles();
        } else if (button.dataset.kindActivity === "body-reset") {
          showPanel("body-reset");
          bodyResetSession = record.flow || {
            stepIndex: 0,
            secondsLeft: 20,
            begun: false,
            running: false,
            finished: false,
          };
          bodyResetSession.running = false;
          $("#body-reset-start").textContent = bodyResetSession.begun
            ? "Resume body reset →"
            : "Begin gently →";
          renderBodyReset();
        } else if (button.dataset.kindActivity === "stretch") {
          showPanel("stretch");
          stretchSession = record.flow || {
            stepIndex: 0,
            secondsLeft: 25,
            running: false,
            finished: false,
          };
          stretchSession.running = false;
          $("#stretch-setup").hidden = !!stretchSession.begun;
          $("#stretch-running").hidden =
            !stretchSession.begun || stretchSession.finished;
          $("#stretch-complete").hidden = !stretchSession.finished;
          $("#stretch-start").textContent = stretchSession.begun
            ? "Resume stretch →"
            : "Begin the stretch →";
          if (stretchSession.begun && !stretchSession.finished) renderStretch();
        } else showPanel("generic");
        modal.hidden = false;
        document.body.style.overflow = "hidden";
        if (
          ![
            "breath",
            "senses",
            "note",
            "mindful",
            "gratitude",
            "bubble-game",
            "stretch",
            "body-reset",
          ].includes(button.dataset.kindActivity)
        )
          requestAnimationFrame(() => {
            $(".modal-progress span").style.width = "100%";
          });
        if (button.dataset.kindActivity === "breath")
          (breathSession.begun
            ? $("#breath-pause")
            : $("#breath-start")
          ).focus();
        else if (button.dataset.kindActivity === "senses")
          (sensesSession.begun
            ? $("#senses-pause")
            : $("#senses-start")
          ).focus();
        else if (button.dataset.kindActivity === "note")
          $("#kind-note-input").focus();
        else if (button.dataset.kindActivity === "stretch")
          (stretchSession.begun
            ? $("#stretch-pause")
            : $("#stretch-start")
          ).focus();
        else if (button.dataset.kindActivity === "body-reset")
          (bodyResetSession.begun
            ? $("#body-reset-pause")
            : $("#body-reset-start")
          ).focus();
        else $(".modal-card").focus?.();
      }),
    );
    $$(".duration-choice").forEach((button) =>
      button.addEventListener("click", () => {
        if (!breathSession || breathSession.begun) return;
        breathSession.minutes = Number(button.dataset.minutes);
        renderBreath();
        saveFlow(activeActivity, breathSession);
      }),
    );
    $("#breath-start").addEventListener("click", () => {
      breathSession.begun = true;
      breathSession.running = true;
      $("#breath-setup").hidden = true;
      $("#breath-running").hidden = false;
      startBreathingTimer();
    });
    $("#breath-pause").addEventListener("click", () => {
      if (!breathSession) return;
      if (breathSession.running) {
        clearBreathTimer();
        breathSession.running = false;
        saveFlow(activeActivity, breathSession);
        renderBreath();
      } else startBreathingTimer();
    });
    $("#breath-stop").addEventListener("click", () => finishBreathing());
    $("#breath-voice-toggle").addEventListener("click", () =>
      setVoiceEnabled(!voiceEnabled),
    );
    $("#breath-repeat").addEventListener("click", () =>
      speakCalm(
        `${breathPhases[breathSession?.phaseIndex || 0]}. Let your breathing stay easy and comfortable.`,
      ),
    );
    $("#breath-finish").addEventListener("click", () => {
      completeFlow(activeActivity, breathSession);
      closeModal();
    });
    $("#senses-start").addEventListener("click", () => {
      sensesSession.begun = true;
      $("#senses-setup").hidden = true;
      $("#senses-running").hidden = false;
      if (sensesSession.stepIndex >= sensesSlides.length)
        sensesSession = {
          stepIndex: 0,
          secondsLeft: sensesSlides[0].seconds,
          begun: true,
          running: true,
        };
      startSensesTimer();
    });
    $("#senses-pause").addEventListener("click", () => {
      if (!sensesSession) return;
      if (sensesSession.running) {
        clearSensesTimer();
        sensesSession.running = false;
        saveFlow(activeActivity, sensesSession);
        renderSenses();
      } else startSensesTimer();
    });
    $("#senses-next").addEventListener("click", () => {
      if (sensesSession.stepIndex === sensesSlides.length - 1) finishSenses();
      else advanceSenses();
    });
    $("#senses-finish").addEventListener("click", () => {
      completeFlow(activeActivity, sensesSession);
      closeModal();
    });
    $("#senses-voice-toggle").addEventListener("click", () =>
      setVoiceEnabled(!voiceEnabled),
    );
    $("#senses-repeat").addEventListener("click", () => {
      if (sensesSession)
        speakCalm(
          `${sensesSlides[Math.min(sensesSession.stepIndex, sensesSlides.length - 1)].prompt} Take your time.`,
        );
    });
    $("#kind-note-input").addEventListener("input", saveNoteDraft);
    $$(".note-prompt-chip").forEach((button) =>
      button.addEventListener("click", () => {
        const input = $("#kind-note-input");
        const prompt = button.dataset.notePrompt;
        input.value = input.value ? `${input.value}\n${prompt} ` : `${prompt} `;
        input.focus();
        saveNoteDraft();
      }),
    );
    $("#kind-note-save").addEventListener("click", () => {
      const text = $("#kind-note-input").value.trim();
      if (!text) {
        $("#kind-note-input").focus();
        $("#kind-note-input").setCustomValidity(
          "Write a few words before saving, or close to keep this as a draft.",
        );
        $("#kind-note-input").reportValidity();
        $("#kind-note-input").setCustomValidity("");
        return;
      }
      const journal = read("mindful-journal", []);
      journal.unshift({
        date: today,
        text,
        activity: "A kind note to yourself",
      });
      write("mindful-journal", journal.slice(0, 100));
      noteSession = { draft: text, saved: true };
      completeFlow(activeActivity, noteSession);
      closeModal();
    });
    $$(".mindful-choice").forEach((button) =>
      button.addEventListener("click", () => {
        mindfulSession.choice = button.dataset.notice;
        renderMindful();
        startMindfulTimer();
      }),
    );
    $("#mindful-pause").addEventListener("click", () => {
      if (mindfulSession.running) {
        clearMindfulTimer();
        mindfulSession.running = false;
        saveFlow(activeActivity, mindfulSession);
        renderMindful();
      } else startMindfulTimer();
    });
    $("#mindful-ready").addEventListener("click", finishMindful);
    $$(".reflection-choice").forEach((button) =>
      button.addEventListener("click", () => {
        $$(".reflection-choice").forEach((item) =>
          item.classList.toggle("selected", item === button),
        );
        mindfulSession.reflection = button.textContent;
        saveFlow(activeActivity, mindfulSession);
      }),
    );
    $("#mindful-finish").addEventListener("click", () => {
      completeFlow(activeActivity, mindfulSession);
      closeModal();
    });
    $("#good-thing-input").addEventListener("input", () => {
      if (!gratitudeSession) return;
      gratitudeSession.items[gratitudeSession.stepIndex] =
        $("#good-thing-input").value;
      saveFlow(activeActivity, gratitudeSession);
    });
    $("#good-thing-back").addEventListener("click", () => {
      if (gratitudeSession.stepIndex > 0) {
        gratitudeSession.items[gratitudeSession.stepIndex] =
          $("#good-thing-input").value;
        gratitudeSession.stepIndex--;
        gratitudeRender();
        saveFlow(activeActivity, gratitudeSession);
      }
    });
    $("#good-thing-skip").addEventListener("click", () => {
      gratitudeSession.items[gratitudeSession.stepIndex] =
        $("#good-thing-input").value;
      if (gratitudeSession.stepIndex < 2) gratitudeSession.stepIndex++;
      else gratitudeSession.finished = true;
      gratitudeRender();
      saveFlow(activeActivity, gratitudeSession);
    });
    $("#good-thing-next").addEventListener("click", () => {
      gratitudeSession.items[gratitudeSession.stepIndex] =
        $("#good-thing-input").value.trim();
      if (!gratitudeSession.items[gratitudeSession.stepIndex]) {
        $("#good-thing-input").focus();
        return;
      }
      if (gratitudeSession.stepIndex < 2) gratitudeSession.stepIndex++;
      else gratitudeSession.finished = true;
      gratitudeRender();
      saveFlow(activeActivity, gratitudeSession);
    });
    $("#good-thing-finish").addEventListener("click", () => {
      completeFlow(activeActivity, gratitudeSession);
      closeModal();
    });
    $("#bubble-game-finish").addEventListener("click", () => {
      bubbleSession.finished = true;
      completeFlow(activeActivity, bubbleSession);
      closeModal();
    });
    $("#stretch-start").addEventListener("click", () => {
      stretchSession.begun = true;
      $("#stretch-setup").hidden = true;
      $("#stretch-running").hidden = false;
      startStretchTimer();
    });
    $("#stretch-repeat").addEventListener("click", speakStretch);
    $("#stretch-voice-toggle").addEventListener("click", () =>
      setVoiceEnabled(!voiceEnabled),
    );
    $("#stretch-pause").addEventListener("click", () => {
      if (stretchSession.running) {
        clearStretchTimer();
        stretchSession.running = false;
        if ("speechSynthesis" in window) speechSynthesis.cancel();
        renderStretch();
        saveFlow(activeActivity, stretchSession);
      } else startStretchTimer();
    });
    $("#stretch-back").addEventListener("click", () => {
      if (stretchSession.stepIndex > 0) {
        stretchSession.stepIndex--;
        stretchSession.secondsLeft = 25;
        renderStretch();
        if (stretchSession.running) speakStretch();
        saveFlow(activeActivity, stretchSession);
      }
    });
    $("#stretch-next").addEventListener("click", () => {
      if (stretchSession.stepIndex === stretchSteps.length - 1) {
        finishStretch();
        return;
      }
      stretchSession.stepIndex++;
      stretchSession.secondsLeft = 25;
      renderStretch();
      if (stretchSession.running) speakStretch();
      saveFlow(activeActivity, stretchSession);
    });
    $("#stretch-finish").addEventListener("click", () => {
      completeFlow(activeActivity, stretchSession);
      closeModal();
    });
    $("#body-reset-start").addEventListener("click", () => {
      bodyResetSession.begun = true;
      $("#body-reset-setup").hidden = true;
      $("#body-reset-running").hidden = false;
      startBodyResetTimer();
    });
    $("#body-reset-repeat").addEventListener("click", speakBodyReset);
    $("#body-reset-voice-toggle").addEventListener("click", () =>
      setVoiceEnabled(!voiceEnabled),
    );
    $("#body-reset-pause").addEventListener("click", () => {
      if (bodyResetSession.running) {
        clearBodyResetTimer();
        bodyResetSession.running = false;
        if ("speechSynthesis" in window) speechSynthesis.cancel();
        renderBodyReset();
        saveFlow(activeActivity, bodyResetSession);
      } else startBodyResetTimer();
    });
    $("#body-reset-back").addEventListener("click", () => {
      if (bodyResetSession.stepIndex > 0) {
        bodyResetSession.stepIndex--;
        bodyResetSession.secondsLeft = 20;
        renderBodyReset();
        if (bodyResetSession.running) speakBodyReset();
        saveFlow(activeActivity, bodyResetSession);
      }
    });
    $("#body-reset-next").addEventListener("click", () => {
      if (bodyResetSession.stepIndex === bodyResetSteps.length - 1) {
        finishBodyReset();
        return;
      }
      bodyResetSession.stepIndex++;
      bodyResetSession.secondsLeft = 20;
      renderBodyReset();
      if (bodyResetSession.running) speakBodyReset();
      saveFlow(activeActivity, bodyResetSession);
    });
    $("#body-reset-finish").addEventListener("click", () => {
      completeFlow(activeActivity, bodyResetSession);
      closeModal();
    });
    $(".modal-close").addEventListener("click", closeModal);
    $(".modal-done").addEventListener("click", () => {
      if (activeActivity) {
        const previous = activityHistory[activeActivity] || {};
        activityHistory[activeActivity] = {
          ...previous,
          started: true,
          completed: true,
          completedAt: today,
          completedCount: (previous.completedCount || 0) + 1,
        };
        write("mindful-activities", activityHistory);
      }
      closeModal();
      updateActivityButtons();
    });
    $(".voice-cue").addEventListener("click", () => {
      if ("speechSynthesis" in window)
        speakCalm(
          "Drop your shoulders. Roll them slowly back three times, if that feels comfortable. Reach both arms overhead only as far as feels good, take one easy breath, and let them fall softly. Take your time.",
        );
      else
        $(".voice-cue").textContent =
          "Spoken cues are unavailable in this browser";
    });
    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeModal();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !modal.hidden) closeModal();
    });
  }

  // Daily check-in: keep a small, local history and let the visitor revisit it.
  const checkinForm = $("#checkin-form");
  if (checkinForm) {
    let mood = "";
    let editingIndex = -1;
    let currentStep = 1;
    const showStep = (step) => {
      currentStep = step;
      $$(".checkin-step").forEach((section) => {
        const active = Number(section.dataset.step) === step;
        section.hidden = !active;
        section.classList.toggle("active", active);
      });
      $$(".wizard-step").forEach((item) =>
        item.classList.toggle("active", Number(item.dataset.stepDot) <= step),
      );
    };
    $$(".wizard-next").forEach((button) =>
      button.addEventListener("click", () => {
        if (currentStep === 1 && !mood) {
          $(".mood-options").classList.add("needs-choice");
          $(".mood-options").scrollIntoView({
            behavior: "smooth",
            block: "center",
          });
          return;
        }
        showStep(Number(button.dataset.next));
      }),
    );
    $$(".wizard-back").forEach((button) =>
      button.addEventListener("click", () =>
        showStep(Number(button.dataset.back)),
      ),
    );
    $$(".mood-option").forEach((button) =>
      button.addEventListener("click", () => {
        mood = button.dataset.mood;
        $(".mood-options").classList.remove("needs-choice");
        $$(".mood-option").forEach((item) =>
          item.classList.toggle("selected", item === button),
        );
      }),
    );
    $$(".need-chip").forEach((button) =>
      button.addEventListener("click", () =>
        button.classList.toggle("selected"),
      ),
    );
    const note = $("#checkin-note");
    note.addEventListener("input", () => {
      $("#note-count").textContent = `${note.value.length} / 400`;
    });
    const stress = $("#stress-level"),
      happiness = $("#happiness-level");
    [stress, happiness].forEach((input) =>
      input?.addEventListener("input", () => {
        $(`#${input.id.replace("-level", "-value")}`).textContent = input.value;
      }),
    );
    const showConfirmation = (entry) => {
      mood = entry.mood;
      $$(".mood-option").forEach((item) =>
        item.classList.toggle("selected", item.dataset.mood === mood),
      );
      $$(".need-chip").forEach((item) =>
        item.classList.toggle(
          "selected",
          entry.needs.includes(item.textContent),
        ),
      );
      note.value = entry.note || "";
      $("#note-count").textContent = `${note.value.length} / 400`;
      if (stress) {
        stress.value = entry.stress ?? 5;
        $("#stress-value").textContent = stress.value;
      }
      if (happiness) {
        happiness.value = entry.happiness ?? 5;
        $("#happiness-value").textContent = happiness.value;
      }
      $(".confirm-summary").textContent =
        `You noted feeling ${entry.mood.toLowerCase()}, with stress at ${entry.stress ?? 5} and happiness at ${entry.happiness ?? 5}${entry.needs.length ? `, and needing ${entry.needs.join(", ").toLowerCase()}` : ""}.`;
      checkinForm.hidden = true;
      $(".checkin-confirm").hidden = false;
    };
    checkinForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!mood) return;
      const history = read("haven-checkins", []);
      const entry = {
        date: today,
        mood,
        stress: Number(stress?.value ?? 5),
        happiness: Number(happiness?.value ?? 5),
        needs: $$(".need-chip.selected").map((item) => item.textContent),
        note: note.value.trim(),
      };
      if (editingIndex >= 0 && history[editingIndex])
        history[editingIndex] = entry;
      else history.unshift(entry);
      write("haven-checkins", history.slice(0, 365));
      showConfirmation(entry);
    });
    $("#edit-checkin").addEventListener("click", () => {
      const history = read("haven-checkins", []);
      editingIndex = history.findIndex((entry) => entry.date === today);
      if (editingIndex >= 0) {
        const entry = history[editingIndex];
        mood = entry.mood;
        stress.value = entry.stress ?? 5;
        happiness.value = entry.happiness ?? 5;
        $("#stress-value").textContent = stress.value;
        $("#happiness-value").textContent = happiness.value;
        note.value = entry.note || "";
        $$(".need-chip").forEach((chip) =>
          chip.classList.toggle(
            "selected",
            entry.needs.includes(chip.textContent),
          ),
        );
      }
      $(".checkin-confirm").hidden = true;
      checkinForm.hidden = false;
      showStep(1);
    });
    const existingToday = read("haven-checkins", []).find(
      (entry) => entry.date === today,
    );
    if (existingToday) showConfirmation(existingToday);
  }

  // Profile identity and preferences are stored locally in this browser.
  const profileName = $("#profile-name");
  if (profileName) {
    const profile = read("haven-profile", {});
    const nameInput = profileName,
      emailInput = $("#profile-email-input");
    if (profile.name) nameInput.value = profile.name;
    if (profile.email) emailInput.value = profile.email;
    const bioInput = $("#profile-bio"),
      avatarInput = $("#profile-avatar");
    if (profile.bio && bioInput) bioInput.value = profile.bio;
    if (profile.avatar && avatarInput) avatarInput.value = profile.avatar;
    const renderProfile = () => {
      $("#profile-display-name").textContent = nameInput.value || "Your name";
      $("#profile-email").textContent =
        emailInput.value || "Add an email address";
      $("#profile-initial").textContent =
        avatarInput?.value || (nameInput.value.trim()[0] || "M").toUpperCase();
    };
    renderProfile();
    $("#edit-profile").addEventListener("click", () => {
      [nameInput, emailInput, bioInput, avatarInput]
        .filter(Boolean)
        .forEach((input) => {
          input.disabled = false;
        });
      $("#save-profile").hidden = false;
      $("#edit-profile").hidden = true;
      nameInput.focus();
    });
    $("#save-profile").addEventListener("click", () => {
      if (
        !nameInput.value.trim() ||
        (emailInput.value && !emailInput.validity.valid)
      ) {
        (nameInput.value.trim() ? emailInput : nameInput).focus();
        return;
      }
      write("haven-profile", {
        name: nameInput.value.trim(),
        email: emailInput.value.trim(),
        bio: bioInput?.value.trim() || "",
        avatar: avatarInput?.value || "",
      });
      [nameInput, emailInput, bioInput, avatarInput]
        .filter(Boolean)
        .forEach((input) => {
          input.disabled = true;
        });
      $("#save-profile").hidden = true;
      $("#edit-profile").hidden = false;
      renderProfile();
      $$(".top-profile span:nth-child(2)").forEach((name) => {
        name.textContent = nameInput.value.trim().split(" ")[0];
      });
    });
    const prefs = read("haven-preferences", {
      reminders: true,
      grounding: false,
      messages: true,
    });
    const prefInputs = {
      reminders: $("#pref-reminders"),
      grounding: $("#pref-grounding"),
      messages: $("#pref-messages"),
    };
    Object.entries(prefInputs).forEach(([key, input]) => {
      input.checked = !!prefs[key];
      input.addEventListener("change", () => {
        const next = Object.fromEntries(
          Object.entries(prefInputs).map(([name, item]) => [
            name,
            item.checked,
          ]),
        );
        write("haven-preferences", next);
        $("#preferences-status").textContent =
          "Preferences saved on this device.";
        clearTimeout(input._statusTimer);
        input._statusTimer = setTimeout(() => {
          $("#preferences-status").textContent = "";
        }, 2200);
      });
    });
    const applyTheme = (theme) => {
      document.documentElement.dataset.theme = theme;
      $$(".theme-swatch").forEach((button) =>
        button.classList.toggle("selected", button.dataset.theme === theme),
      );
    };
    applyTheme(read("mindful-theme", "sage"));
    $$(".theme-swatch").forEach((button) =>
      button.addEventListener("click", () => {
        write("mindful-theme", button.dataset.theme);
        applyTheme(button.dataset.theme);
        $("#preferences-status").textContent =
          "Interface colors saved on this device.";
      }),
    );
  }

  const preferredTheme = read("mindful-theme", "sage");
  if (!document.querySelector(".theme-swatch"))
    document.documentElement.dataset.theme = preferredTheme;

  // Shared check-in count and saved resource list on the profile page.
  const total = $("#checkin-total");
  if (total) total.textContent = read("haven-checkins", []).length;
  const savedList = $("#saved-list");
  const saved = read("haven-saved-resources", []);
  if (savedList && saved.length) {
    savedList.innerHTML = "";
    saved.forEach((item) => {
      const row = document.createElement("div");
      row.className = "saved-item";
      const title = document.createElement("span");
      title.textContent = item.title;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "×";
      remove.setAttribute("aria-label", `Remove ${item.title}`);
      remove.addEventListener("click", () => {
        write(
          "haven-saved-resources",
          read("haven-saved-resources", []).filter(
            (savedItem) => savedItem.id !== item.id,
          ),
        );
        row.remove();
        if (!savedList.children.length)
          savedList.innerHTML =
            '<p class="empty-saved">Your saved resources will appear here.</p>';
      });
      row.append(title, remove);
      savedList.append(row);
    });
  }

  // Dashboard: summarize recent check-ins and suggest a small activity.
  if ($("#home-chart")) {
    const history = read("haven-checkins", [])
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));
    const uniqueDates = new Set(history.map((entry) => entry.date));
    let streak = 0;
    let cursor = new Date();
    if (!uniqueDates.has(today)) cursor.setDate(cursor.getDate() - 1);
    while (uniqueDates.has(localDate(cursor)) && streak < 365) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }
    $("#home-streak").textContent = streak;
    $("#streak-hint").textContent = streak
      ? `${streak} ${streak === 1 ? "day" : "days"} of showing up for yourself`
      : "Start with one check-in today";
    const chart = $("#home-chart");
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - index));
      return localDate(date);
    });
    const entriesByDate = new Map(history.map((entry) => [entry.date, entry]));
    chart.innerHTML = "";
    days.forEach((date, index) => {
      const entry = entriesByDate.get(date);
      const column = document.createElement("div");
      column.className = "mini-chart-column";
      const bars = document.createElement("div");
      bars.className = "mini-chart-bars";
      if (entry) {
        const stressBar = document.createElement("i");
        stressBar.className = "bar-stress";
        stressBar.style.height = `${Math.max(8, Number(entry.stress ?? 5) * 10)}%`;
        stressBar.title = `Stress ${entry.stress ?? 5} of 10`;
        const happyBar = document.createElement("i");
        happyBar.className = "bar-happy";
        happyBar.style.height = `${Math.max(8, Number(entry.happiness ?? 5) * 10)}%`;
        happyBar.title = `Happiness ${entry.happiness ?? 5} of 10`;
        bars.append(stressBar, happyBar);
      } else bars.classList.add("chart-empty");
      const label = document.createElement("span");
      label.textContent = ["S", "M", "T", "W", "T", "F", "S"][
        new Date(`${date}T12:00:00`).getDay()
      ];
      column.append(bars, label);
      chart.append(column);
    });
  }

  // Daily routine: per-day self-care log and a simple seven-day visual summary.
  const routineForm = $("#routine-form");
  if (routineForm) {
    const allRoutines = read("mindful-routines", {});
    const dateLabel = new Intl.DateTimeFormat(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    }).format(new Date());
    $("#routine-date").textContent = dateLabel;
    let entry = allRoutines[today] || {};
    $("#sleep-hours").value = entry.sleep ?? "";
    $("#water-cups").value = entry.water ?? "";
    $("#movement-mins").value = entry.movement ?? "";
    $("#routine-note").value = entry.note ?? "";
    routineForm.addEventListener("submit", (event) => {
      event.preventDefault();
      entry = allRoutines[today] = {
        sleep:
          $("#sleep-hours").value === ""
            ? null
            : Number($("#sleep-hours").value),
        water:
          $("#water-cups").value === "" ? null : Number($("#water-cups").value),
        movement:
          $("#movement-mins").value === ""
            ? null
            : Number($("#movement-mins").value),
        note: $("#routine-note").value.trim(),
      };
      write("mindful-routines", allRoutines);
      $("#routine-status").textContent =
        "Saved. Thanks for taking a moment to notice.";
      drawRoutineChart(allRoutines);
      renderRoutineInsight();
    });
    const drawRoutineChart = (records) => {
      const chart = $("#routine-chart");
      chart.innerHTML = "";
      for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        const key = localDate(date);
        const record = records[key] || {};
        const column = document.createElement("div");
        column.className = "routine-chart-column";
        const bars = document.createElement("div");
        bars.className = "routine-bars";
        [
          ["sleep", "sleep-bar", 12],
          ["water", "water-bar", 8],
          ["movement", "move-bar", 30],
        ].forEach(([keyName, className, scale]) => {
          const bar = document.createElement("i");
          bar.className = className;
          const val = record[keyName];
          bar.style.height =
            val == null
              ? "3px"
              : `${Math.min(100, Math.max(5, (Number(val) / scale) * 100))}%`;
          bar.title = `${keyName}: ${val == null ? "not logged" : val}`;
          bars.append(bar);
        });
        const label = document.createElement("span");
        label.textContent = new Intl.DateTimeFormat(undefined, {
          weekday: "narrow",
        }).format(date);
        column.append(bars, label);
        chart.append(column);
      }
    };
    const renderRoutineInsight = () => {
      const routineDates = Object.keys(allRoutines).sort();
      const previousDate = new Date();
      previousDate.setDate(previousDate.getDate() - 1);
      const previous = allRoutines[localDate(previousDate)];
      if (
        entry.sleep != null &&
        previous?.sleep != null &&
        entry.sleep < previous.sleep
      ) {
        $("#routine-insight-copy").textContent =
          "You logged less sleep than the day before. If today feels slower, you can give yourself room to take it gently.";
      } else if (entry.water != null && entry.water < 4) {
        $("#routine-insight-copy").textContent =
          "You logged a little water today. If it feels supportive, take a moment for a glass now.";
      } else if (entry.movement != null && entry.movement === 0) {
        $("#routine-insight-copy").textContent =
          "Today had no movement logged. Rest counts, too; gentle movement is only an option if it feels good.";
      } else if (routineDates.length > 1) {
        $("#routine-insight-copy").textContent =
          "You’ve been noticing your everyday rhythms. See whether one small habit feels especially supportive this week.";
      } else {
        $("#routine-insight-copy").textContent =
          "Rest, movement, water, and connection can all look different from day to day.";
      }
    };
    drawRoutineChart(allRoutines);
    renderRoutineInsight();
  }

  // Journaling is stored locally. Prompts are supportive reflections, not a clinical assessment.
  if ($("#journal-entry")) {
    const prompts = [
      [
        "You can take this one step at a time.",
        "A small, kind action may be enough for this moment. What would feel manageable in the next ten minutes?",
      ],
      [
        "What would you say to someone you care about?",
        "Try offering those same patient words to yourself. You deserve the kindness you give to others.",
      ],
      [
        "Notice what is within reach.",
        "You do not need to solve everything right now. Is there one thing you can ask for, pause, or let wait?",
      ],
      [
        "Let your needs count, too.",
        "Rest and support are real needs. What might help you feel a little more supported today?",
      ],
    ];
    let promptIndex = Math.floor(Math.random() * prompts.length);
    const showPrompt = () => {
      $("#reflection-title").textContent = prompts[promptIndex][0];
      $("#reflection-copy").textContent = prompts[promptIndex][1];
    };
    showPrompt();
    $("#new-reflection").addEventListener("click", () => {
      promptIndex = (promptIndex + 1) % prompts.length;
      showPrompt();
    });
    const input = $("#journal-entry");
    input.addEventListener("input", () => {
      $("#journal-count").textContent = `${input.value.length} / 1200`;
      const words = input.value.toLowerCase();
      if (/(stress|anxious|anxiety|overwhelm|panic)/.test(words)) {
        $("#reflection-title").textContent =
          "A grounding practice may help you pause.";
        $("#reflection-copy").textContent =
          "You mentioned stress or anxiety. If it feels useful, try naming what is around you or explore a short grounding guide.";
      } else if (/(sleep|tired|exhaust|rest)/.test(words)) {
        $("#reflection-title").textContent = "Rest is worth making room for.";
        $("#reflection-copy").textContent =
          "You mentioned rest or sleep. A softer wind-down or a conversation with someone you trust may be a next step.";
      } else if (/(lonely|alone|friend|connect|people)/.test(words)) {
        $("#reflection-title").textContent =
          "Connection can start with one small reach-out.";
        $("#reflection-copy").textContent =
          "You mentioned connection. If it feels right, think of one person you could send a simple hello to.";
      } else showPrompt();
    });
    const drawJournal = () => {
      const container = $("#journal-history"),
        entries = read("mindful-journal", []);
      container.replaceChildren();
      if (!entries.length) {
        const empty = document.createElement("p");
        empty.className = "empty-saved";
        empty.textContent = "Your saved reflections will appear here.";
        container.append(empty);
        return;
      }
      entries.slice(0, 5).forEach((entry) => {
        const card = document.createElement("article");
        card.className = "journal-history-item";
        const date = document.createElement("span");
        date.className = "journal-history-date";
        date.textContent = new Intl.DateTimeFormat(undefined, {
          month: "short",
          day: "numeric",
        }).format(new Date(`${entry.date}T12:00:00`));
        const body = document.createElement("p");
        body.textContent = entry.text;
        card.append(date, body);
        container.append(card);
      });
    };
    drawJournal();
    $("#save-journal").addEventListener("click", () => {
      const text = input.value.trim();
      if (!text) {
        input.focus();
        $("#journal-status").textContent =
          "Add a few words whenever you’re ready.";
        return;
      }
      const entries = read("mindful-journal", []);
      entries.unshift({ date: today, text });
      write("mindful-journal", entries.slice(0, 100));
      input.value = "";
      $("#journal-count").textContent = "0 / 1200";
      $("#journal-status").textContent = "Saved for you on this device.";
      drawJournal();
    });
  }

  // Resource filtering and bookmarks.
  const resourceItems = $$(".resource-item");
  let category = "all";
  const searchInput = $("#resource-search");
  const applyResourceFilter = () => {
    let visible = 0;
    const query = (searchInput?.value || "").trim().toLowerCase();
    resourceItems.forEach((item) => {
      const matches =
        (category === "all" || item.dataset.category === category) &&
        (!query ||
          item.dataset.search.includes(query) ||
          item.querySelector("h3").textContent.toLowerCase().includes(query) ||
          item.querySelector("p").textContent.toLowerCase().includes(query));
      item.hidden = !matches;
      if (matches) visible++;
    });
    let empty = $(".resource-empty");
    if (!visible && resourceItems.length) {
      if (!empty) {
        empty = document.createElement("p");
        empty.className = "resource-empty";
        $(".resource-list").append(empty);
      }
      empty.textContent = "No resources match that search. Try another topic.";
      empty.hidden = false;
    } else if (empty) empty.hidden = true;
  };
  $$("[data-resource-filter]").forEach((button) =>
    button.addEventListener("click", () => {
      category = button.dataset.resourceFilter;
      $$("[data-resource-filter]").forEach((item) =>
        item.classList.toggle("active", item === button),
      );
      applyResourceFilter();
    }),
  );
  if (searchInput) searchInput.addEventListener("input", applyResourceFilter);
  const savedIds = new Set(saved.map((item) => item.id));
  $$(".save-resource").forEach((button) => {
    const update = () => {
      const active = savedIds.has(button.dataset.id);
      button.classList.toggle("saved", active);
      button.textContent = active ? "♥" : "♡";
      button.setAttribute(
        "aria-label",
        `${active ? "Unsave" : "Save"} ${button.dataset.title}`,
      );
    };
    update();
    button.addEventListener("click", () => {
      let items = read("haven-saved-resources", []);
      if (savedIds.has(button.dataset.id)) {
        savedIds.delete(button.dataset.id);
        items = items.filter((item) => item.id !== button.dataset.id);
      } else {
        savedIds.add(button.dataset.id);
        items.push({ id: button.dataset.id, title: button.dataset.title });
      }
      write("haven-saved-resources", items);
      update();
    });
  });
})();
