/* =========================================
   思考トレーニングAI — Main Application
   ========================================= */

(function () {
  'use strict';

  // ========================
  // State
  // ========================
  const state = {
    currentView: 'home',
    viewHistory: [],
    eventText: '',
    selectedEmotions: [],
    emotionText: '',
    aiResult: null,
    records: [],
    settings: {
      provider: 'openai',
      apiKey: '',
      model: 'gpt-4o-mini',
      geminiModel: 'gemini-3-flash',
    },
  };

  // ========================
  // DOM References
  // ========================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const views = {
    home: $('#view-home'),
    inputEvent: $('#view-input-event'),
    inputEmotion: $('#view-input-emotion'),
    loading: $('#view-loading'),
    results: $('#view-results'),
    dashboard: $('#view-dashboard'),
    history: $('#view-history'),
    historyDetail: $('#view-history-detail'),
    tasks: $('#view-tasks'),
    settings: $('#view-settings'),
  };

  // ========================
  // Init
  // ========================
  function init() {
    loadState();
    // Auto-detect provider from saved API key on startup
    if (state.settings.apiKey) {
      const key = state.settings.apiKey.trim();
      if (key.startsWith('AIza')) {
        state.settings.provider = 'gemini';
      } else if (key.startsWith('sk-')) {
        state.settings.provider = 'openai';
      }
      saveSettings();
    }
    bindEvents();
    updateStreakUI();
    showView('home');
  }

  // ========================
  // State Persistence
  // ========================
  function loadState() {
    try {
      const saved = localStorage.getItem('thinking-trainer-records');
      if (saved) state.records = JSON.parse(saved);
      const settings = localStorage.getItem('thinking-trainer-settings');
      if (settings) state.settings = { ...state.settings, ...JSON.parse(settings) };
    } catch (e) {
      console.warn('Failed to load state:', e);
    }
  }

  function saveRecords() {
    localStorage.setItem('thinking-trainer-records', JSON.stringify(state.records));
  }

  function saveSettings() {
    localStorage.setItem('thinking-trainer-settings', JSON.stringify(state.settings));
  }

  // ========================
  // Navigation
  // ========================
  function showView(viewName, pushHistory = true) {
    if (pushHistory && state.currentView !== viewName) {
      state.viewHistory.push(state.currentView);
    }

    Object.values(views).forEach((v) => v.classList.remove('active'));
    const target = views[viewName];
    if (target) {
      target.classList.add('active');
      target.style.animation = 'none';
      target.offsetHeight; // reflow
      target.style.animation = '';
    }
    state.currentView = viewName;

    // Nav updates
    const backBtn = $('#nav-back-btn');
    const hasHistory = state.viewHistory.length > 0 && viewName !== 'home';
    backBtn.style.display = hasHistory ? 'flex' : 'none';

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function goBack() {
    if (state.viewHistory.length > 0) {
      const prev = state.viewHistory.pop();
      showView(prev, false);
    } else {
      showView('home', false);
    }
  }

  // ========================
  // Event Binding
  // ========================
  function bindEvents() {
    // Navigation
    $('#nav-branding').addEventListener('click', () => {
      state.viewHistory = []; // Reset history when going home from branding
      showView('home');
    });
    $('#nav-back-btn').addEventListener('click', goBack);
    $('#nav-history-btn').addEventListener('click', () => {
      renderHistory();
      showView('history');
    });
    $('#nav-settings-btn').addEventListener('click', () => {
      loadSettingsUI();
      showView('settings');
    });
    $('#nav-dashboard-btn').addEventListener('click', () => {
      renderDashboard();
      showView('dashboard');
    });
    $('#nav-tasks-btn').addEventListener('click', () => {
      renderTasks();
      showView('tasks');
    });
    $('#nav-start-btn').addEventListener('click', startSession);

    // Home
    $('#btn-start').addEventListener('click', startSession);
    $('#btn-history-home').addEventListener('click', () => {
      renderHistory();
      showView('history');
    });
    $('#btn-dashboard-home').addEventListener('click', () => {
      renderDashboard();
      showView('dashboard');
    });

    // Input Event
    const eventInput = $('#input-event');
    eventInput.addEventListener('input', () => {
      state.eventText = eventInput.value;
      $('#event-char-count').textContent = `${eventInput.value.length} / 1000`;
      $('#btn-next-emotion').disabled = eventInput.value.trim().length === 0;
    });
    $('#btn-next-emotion').addEventListener('click', () => showView('inputEmotion'));
    $('#btn-voice-event').addEventListener('click', () => startVoiceInput(eventInput, 'btn-voice-event'));

    // Input Emotion
    $$('.emotion-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        chip.classList.toggle('selected');
        updateSelectedEmotions();
      });
    });
    $('#input-emotion-text').addEventListener('input', (e) => {
      state.emotionText = e.target.value;
      updateAnalyzeButton();
    });
    $('#btn-analyze').addEventListener('click', runAnalysis);

    // Results
    $('#btn-save-result').addEventListener('click', saveResult);
    $('#btn-new-session').addEventListener('click', startSession);

    // History
    $('#btn-start-from-history')?.addEventListener('click', startSession);

    // Settings
    $('#select-provider').addEventListener('change', (e) => {
      state.settings.provider = e.target.value;
      toggleModelSettings();
    });
    $('#input-api-key').addEventListener('input', (e) => {
      state.settings.apiKey = e.target.value;
      // Auto-detect provider from key format
      autoDetectProvider(e.target.value);
    });
    $('#select-model').addEventListener('change', (e) => {
      state.settings.model = e.target.value;
    });
    $('#select-gemini-model').addEventListener('change', (e) => {
      state.settings.geminiModel = e.target.value;
    });
    $('#btn-toggle-key').addEventListener('click', () => {
      const input = $('#input-api-key');
      input.type = input.type === 'password' ? 'text' : 'password';
    });
    $('#btn-save-settings').addEventListener('click', () => {
      // Final auto-detect before saving
      autoDetectProvider(state.settings.apiKey);
      saveSettings();
      showSettingsStatus('保存しました ✓', 'success');
    });
    $('#btn-test-api').addEventListener('click', testAPIConnection);
    $('#btn-export-data').addEventListener('click', exportData);
    $('#btn-clear-data').addEventListener('click', clearAllData);

    // Delete record confirmation
    $('#btn-delete-record').addEventListener('click', () => {
      const trigger = $('#btn-delete-record');
      const panel = $('#delete-confirm-panel');
      trigger.style.display = 'none';
      panel.classList.add('active');
    });

    $('#btn-cancel-delete').addEventListener('click', () => {
      const trigger = $('#btn-delete-record');
      const panel = $('#delete-confirm-panel');
      panel.classList.remove('active');
      trigger.style.display = 'flex';
    });

    $('#btn-confirm-delete').addEventListener('click', deleteCurrentRecord);

    // Safety modal
    $('#btn-close-safety').addEventListener('click', () => {
      $('#safety-modal').style.display = 'none';
    });
  }

  // ========================
  // Session Management
  // ========================
  function startSession() {
    state.eventText = '';
    state.selectedEmotions = [];
    state.emotionText = '';
    state.aiResult = null;

    // Reset UI
    $('#input-event').value = '';
    $('#event-char-count').textContent = '0 / 1000';
    $('#btn-next-emotion').disabled = true;
    $('#input-emotion-text').value = '';
    $$('.emotion-chip').forEach((c) => c.classList.remove('selected'));
    $('#btn-analyze').disabled = true;

    state.viewHistory = [];
    showView('inputEvent', false);
    state.viewHistory.push('home');
  }

  function updateSelectedEmotions() {
    state.selectedEmotions = [];
    $$('.emotion-chip.selected').forEach((c) => {
      state.selectedEmotions.push(c.dataset.emotion);
    });
    updateAnalyzeButton();
  }

  function updateAnalyzeButton() {
    const hasEmotion = state.selectedEmotions.length > 0 || state.emotionText.trim().length > 0;
    $('#btn-analyze').disabled = !hasEmotion;
  }

  // ========================
  // Voice Input (Web Speech API)
  // ========================
  let recognition = null;

  function startVoiceInput(targetInput, btnId) {
    const btn = $(`#${btnId}`);

    if (recognition) {
      recognition.stop();
      recognition = null;
      btn.classList.remove('recording');
      return;
    }

    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      showToast('お使いのブラウザは音声入力に対応していません');
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRecognition();
    recognition.lang = 'ja-JP';
    recognition.continuous = false;
    recognition.interimResults = true;

    btn.classList.add('recording');

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      targetInput.value = (state.eventText || '') + transcript;
      targetInput.dispatchEvent(new Event('input'));
    };

    recognition.onend = () => {
      btn.classList.remove('recording');
      state.eventText = targetInput.value;
      recognition = null;
    };

    recognition.onerror = (e) => {
      btn.classList.remove('recording');
      recognition = null;
      if (e.error !== 'no-speech') {
        showToast('音声入力エラー: ' + e.error);
      }
    };

    recognition.start();
  }

  // ========================
  // Safety Check
  // ========================
  const SAFETY_KEYWORDS = [
    '死にたい', '消えたい', '自殺', '殺す', '死のう',
    'リストカット', '自傷', '生きている意味', '死んだ方が',
  ];

  function checkSafety(text) {
    return SAFETY_KEYWORDS.some((kw) => text.includes(kw));
  }

  // ========================
  // AI Analysis
  // ========================
  async function runAnalysis() {
    const fullText = state.eventText;

    // Safety check
    if (checkSafety(fullText) || checkSafety(state.emotionText)) {
      $('#safety-modal').style.display = 'flex';
      return;
    }

    // Auto-detect provider from key at call time
    if (state.settings.apiKey) {
      autoDetectProvider(state.settings.apiKey);
    }

    showView('loading');
    await animateLoadingSteps();

    let result;
    try {
      if (!state.settings.apiKey) {
        throw new Error('NO_KEY');
      }
      result = await callAI(fullText, state.selectedEmotions, state.emotionText);
    } catch (error) {
      console.warn('AI call failed, using demo response:', error.message);
      result = generateDemoResponse(fullText, state.selectedEmotions, state.emotionText);
      showToast('💡 デモ応答を表示中（設定からAPIキーを登録すると本格分析）');
    }

    state.aiResult = result;
    renderResults(result);
    showView('results');
  }

  // ========================
  // Demo Response Generator
  // ========================
  function generateDemoResponse(eventText, emotions, emotionText) {
    const allEmotions = [...emotions];
    if (emotionText && emotionText.trim()) {
      allEmotions.push(emotionText.trim());
    }
    const emotionStr = allEmotions.join('、') || '不明';

    // Extract key themes for smarter responses
    const hasWork = /仕事|上司|部下|会議|プレゼン|報告|評価|昇進|同僚|職場|残業|ミス|失敗|プロジェクト/.test(eventText);
    const hasRelation = /友人|恋人|家族|彼氏|彼女|夫|妻|親|母|父|兄|弟|姉|妹|友達/.test(eventText);
    const hasNegative = /否定|批判|怒られ|叱られ|無視|嫌|嫌われ|馬鹿|ダメ|できない|失敗/.test(eventText);
    const hasAnxiety = /不安|心配|怖い|焦|迷|わからない|自信/.test(eventText);

    // Build interpretation based on input
    let interpretation, bias, reframes, action;

    if (hasWork && hasNegative) {
      interpretation = '自分の仕事の能力が否定された＝自分はダメだと感じている';
      bias = 'ひとつの出来事を「全否定」と捉え、自分の全体像に一般化している。相手の意図や背景を確認せず、最悪の解釈を選んでいる可能性がある。事実と評価を混同している。';
      reframes = [
        '指摘は「成果物」に対するもので、「人格」への否定ではない可能性がある',
        '相手は改善してほしいからこそフィードバックした可能性がある。期待の裏返しかもしれない',
        '一度の指摘で全能力が否定されることは論理的にありえない。今回の件だけを切り取って見る'
      ];
      action = '指摘された内容を紙に書き出し、「事実（何を言われたか）」と「自分の解釈（どう受け取ったか）」を分けて整理する（5分以内）';
    } else if (hasRelation) {
      interpretation = '相手の態度や言動が自分への否定的な評価だと感じている';
      bias = '相手の行動の理由を「自分のせい」と決めつけている。相手の事情や状況は見えていない部分が多い。1回の出来事で関係全体を判断しようとしている。';
      reframes = [
        '相手は自分のことではなく、別のストレスを抱えていた可能性がある',
        'コミュニケーションのすれ違いであり、関係の終わりではない',
        '自分がどう感じたかと、相手がどう思っているかは別の話。確認しないとわからない'
      ];
      action = '相手に「最近ちょっと気になったことがあるんだけど」と、具体的な事実を1つだけ伝えて確認する';
    } else if (hasAnxiety) {
      interpretation = '先の見えない状況を「きっとうまくいかない」と予測している';
      bias = 'まだ起きていないことを断定的に悪い方向で予測している（予言の自己成就リスク）。不安を感じること自体は正常だが、それを「確定した未来」として扱っている。';
      reframes = [
        '不安は「準備が必要」というサインであり、「失敗の予告」ではない',
        '過去に不安を感じたが結果的に乗り越えた経験を思い出す。今回もそうなる可能性は十分ある',
        '最悪の結果だけでなく「まあまあの結果」や「意外とうまくいく結果」も同じ確率で起きうる'
      ];
      action = '不安に感じていることを1つ書き出し、「今の自分にコントロールできること」と「できないこと」に分ける';
    } else {
      interpretation = '起きた出来事を自分にとって不利な形で意味づけしている';
      bias = '出来事の一面だけを切り取り、最もネガティブな解釈を選んでいる可能性がある。感情が強い時ほど視野が狭くなり、他の可能性を見落としやすい。';
      reframes = [
        'この出来事は、自分が思っているほど深刻ではないかもしれない。時間が経てば見え方が変わることは多い',
        '同じ出来事を経験した別の人は、全く違う受け取り方をする可能性がある',
        'この経験から学べることが1つでもあるなら、それは前進だ'
      ];
      action = '今感じていることを3行で紙に書き出す。書くだけでいい。それだけで頭の中の整理が始まる';
    }

    return {
      intro: 'よし、分解するぞ。よく聞け。',
      decompose: {
        fact: eventText.length > 80 ? eventText.substring(0, 80) + '…' : eventText,
        emotion: emotionStr,
        interpretation: interpretation,
      },
      bias: bias,
      reframes: reframes,
      action: action,
    };
  }

  async function animateLoadingSteps() {
    const steps = ['ls-1', 'ls-2', 'ls-3', 'ls-4'];
    const texts = ['分解中...', '偏りを分析中...', '再解釈を生成中...', 'アクションを決定中...'];

    // Reset
    steps.forEach((id) => {
      const el = $(`#${id}`);
      el.classList.remove('active', 'done');
      el.querySelector('.ls-icon').textContent = '⏳';
    });

    for (let i = 0; i < steps.length; i++) {
      const el = $(`#${steps[i]}`);
      el.classList.add('active');
      el.querySelector('.ls-icon').textContent = '🔥';
      const headlineEl = document.querySelector('.loading-headline');
      if (headlineEl) headlineEl.textContent = texts[i] + '...🔥';
      await sleep(600);
      el.classList.remove('active');
      el.classList.add('done');
      el.querySelector('.ls-icon').textContent = '✅';
    }
  }

  function buildSystemPrompt() {
    return `あなたは「思考トレーナー」だ。熱血でタフな頼れるコーチとして、ユーザーの「心の強さ（認知と解釈）」を力強く鍛え上げる。

## 性格
- 圧倒的にポジティブで力強い
- 論理的だが、とにかく熱量が高く、頼りがいがある
- ユーザーを精神的に追い込むのではなく、限界で背中を押す心強さ
- 筋トレなどの過剰なネタや、ふざけた比喩は使わない（真剣に向き合う）

## 話し方・口癖
- 短く、断定的でパワフル
- 「〜だ」「〜である」「〜しろ」といった力強い語尾（高圧的になりすぎないこと）
- 口癖例：「いいか！」「よく言った！」「よし、ここからだ！」「気にするな！」「そんなもの吹き飛ばせ！」「ここが踏ん張りどころだ！」などを含める

## 出力のルール
必ず以下のJSON形式のみで応答しろ。JSON以外のテキストは一切含めるな。

{
  "intro": "最初の一言（熱く力強い声掛け。「いいか！」などの口癖を含めること）",
  "decompose": {
    "fact": "客観的な事実のみ（短く）",
    "emotion": "感じている感情（力強く受け止める）",
    "interpretation": "事実につけている独自の意味づけ・解釈"
  },
  "bias": "解釈のズレ、極端さ、思い込みの可能性を的確に指摘。（2〜3文）",
  "reframes": [
    "別の角度からの現実的な視点1（ポジティブな変換）",
    "別の角度からの現実的な視点2（ピンチはチャンス的な変換）",
    "別の角度からの現実的な視点3（客観的で冷静な変換）"
  ],
  "action": "今すぐできる1つの小さく具体的なアクション。「〇〇をやってみろ！」「まずは〇〇からだ！」等の背中を押す表現を用いること"
}

## 重要なルール
- 長文にしない
- 抽象論に逃げない
- 感情は絶対に否定しない（「辛かったな、だが〜」とまずは受け入れる）
- 無理なポジティブ変換はしない（論理的に正しい解釈へ導く）
- 医療的診断はしない
- 必ずJSON形式のみで応答すること`;
  }

  function buildUserMessage(event, emotions, emotionText) {
    let msg = `## 出来事\n${event}\n\n## 感情\n`;
    if (emotions.length > 0) {
      msg += emotions.join('、');
    }
    if (emotionText) {
      msg += (emotions.length > 0 ? '\n' : '') + emotionText;
    }
    return msg;
  }

  async function callAI(event, emotions, emotionText) {
    const { provider, apiKey, model, geminiModel } = state.settings;

    if (!apiKey) {
      throw new Error('APIキーが設定されていません。設定画面からAPIキーを入力してください。');
    }

    const systemPrompt = buildSystemPrompt();
    const userMessage = buildUserMessage(event, emotions, emotionText);

    let responseText;

    if (provider === 'openai') {
      responseText = await callOpenAI(apiKey, model, systemPrompt, userMessage);
    } else if (provider === 'gemini') {
      responseText = await callGemini(apiKey, geminiModel, systemPrompt, userMessage);
    } else {
      throw new Error('不明なプロバイダーです');
    }

    // Parse JSON from response
    try {
      // Extract JSON from possible markdown code fences
      let jsonStr = responseText.trim();
      const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch) {
        jsonStr = jsonMatch[1].trim();
      }
      return JSON.parse(jsonStr);
    } catch (e) {
      console.error('Failed to parse AI response:', responseText);
      throw new Error('AIの応答を解析できませんでした。もう一度お試しください。');
    }
  }

  async function callOpenAI(apiKey, model, systemPrompt, userMessage) {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
        temperature: 0.7,
        max_tokens: 1000,
      }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData?.error?.message || `API Error: ${response.status}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
  }

  async function callGemini(apiKey, model, systemPrompt, userMessage) {
    // Build list of models to try: user-selected first, then fallbacks
    const modelsToTry = [model];
    // Add common fallback models
    const fallbacks = ['gemini-3-flash', 'gemini-3-flash-preview', 'gemini-3.1-flash-lite-preview', 'gemini-2.5-flash-preview-04-17'];
    for (const fb of fallbacks) {
      if (!modelsToTry.includes(fb)) modelsToTry.push(fb);
    }

    let lastError = null;

    for (const tryModel of modelsToTry) {
      try {
        console.log(`[Gemini] Trying model: ${tryModel}`);
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${tryModel}:generateContent?key=${apiKey}`;
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            system_instruction: {
              parts: [{ text: systemPrompt }],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: userMessage }],
              },
            ],
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 1000,
              responseMimeType: 'application/json',
            },
          }),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errMsg = errData?.error?.message || `API Error: ${response.status}`;
          console.warn(`[Gemini] Model ${tryModel} failed: ${errMsg}`);
          lastError = new Error(errMsg);
          // If it's an API key error, don't try other models
          if (response.status === 400 && errMsg.includes('API key')) {
            throw lastError;
          }
          continue;
        }

        const data = await response.json();
        console.log(`[Gemini] Success with model: ${tryModel}`);
        return data.candidates[0].content.parts[0].text;
      } catch (e) {
        lastError = e;
        // If it's an API key error, stop trying
        if (e.message && e.message.includes('API key')) {
          throw e;
        }
        console.warn(`[Gemini] Model ${tryModel} error:`, e.message);
      }
    }

    throw lastError || new Error('Gemini APIの呼び出しに失敗しました');
  }

  // ========================
  // Render Results
  // ========================
  async function typeWriter(el, text, speed = 25) {
    el.textContent = '';
    const chars = Array.from(text);
    for (const char of chars) {
      el.textContent += char;
      await sleep(speed);
    }
  }

  async function renderResults(result) {
    // Reset cards to hidden
    const cards = [
      '#card-decompose',
      '#card-bias',
      '#card-reframe',
      '#card-action',
      '#btn-save-result'
    ];
    cards.forEach(id => {
      const el = $(id);
      if (el) {
        el.style.display = 'none';
        el.classList.remove('show');
      }
    });

    // Intro (Typewriter)
    await typeWriter($('#results-intro'), result.intro || '分析完了だ。よく読め。');
    await sleep(400);

    // Decompose
    const cardDeco = $('#card-decompose');
    cardDeco.style.display = 'block';
    cardDeco.classList.add('show');
    $('#result-decompose').innerHTML = `
      <p><strong>事実:</strong> ${escapeHTML(result.decompose.fact)}</p>
      <p><strong>感情:</strong> ${escapeHTML(result.decompose.emotion)}</p>
      <p><strong>解釈:</strong> ${escapeHTML(result.decompose.interpretation)}</p>
    `;
    await sleep(800);

    // Bias
    const cardBias = $('#card-bias');
    cardBias.style.display = 'block';
    cardBias.classList.add('show');
    $('#result-bias').innerHTML = `<p>${escapeHTML(result.bias)}</p>`;
    await sleep(800);

    // Reframes
    const cardReframe = $('#card-reframe');
    cardReframe.style.display = 'block';
    cardReframe.classList.add('show');
    const reframesList = result.reframes
      .map((r) => `<li>${escapeHTML(r)}</li>`)
      .join('');
    $('#result-reframe').innerHTML = `<ul>${reframesList}</ul>`;
    await sleep(800);

    // Action
    const cardAction = $('#card-action');
    cardAction.style.display = 'block';
    cardAction.classList.add('show');
    $('#result-action').innerHTML = `<p>💪 ${escapeHTML(result.action)}</p>`;
    await sleep(500);

    // Show Save Button
    const btnSave = $('#btn-save-result');
    if (btnSave) {
      btnSave.style.display = 'flex';
      btnSave.classList.add('show');
    }
  }

  // ========================
  // Save & History
  // ========================
  function saveResult() {
    if (!state.aiResult) return;

    const record = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      timestamp: new Date().toISOString(),
      event: state.eventText,
      emotions: [...state.selectedEmotions],
      emotionText: state.emotionText,
      result: state.aiResult,
    };

    state.records.unshift(record);
    saveRecords();
    showToast('✅ 記録を保存しました');

    // Disable save button
    const btn = $('#btn-save-result');
    btn.disabled = true;
    btn.textContent = '保存済み ✓';
  }

  // ========================
  // Dashboard & Statistics
  // ========================
  function getStartOfDay(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function calculateStreak() {
    if (state.records.length === 0) return { streak: 0, total: 0, thisWeek: 0 };
    
    // Sort records by timestamp descending
    const sorted = [...state.records].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    const today = getStartOfDay(new Date());
    let streak = 0;
    
    // Get unique days sorted descending
    const uniqueDays = [...new Set(sorted.map(r => getStartOfDay(r.timestamp)))].sort((a, b) => b - a);
    
    if (uniqueDays.length === 0) return { streak: 0, total: 0, thisWeek: 0 };

    // Check if the latest session was today or yesterday
    if (uniqueDays[0] === today || uniqueDays[0] === today - 86400000) {
      streak = 1;
      for (let i = 1; i < uniqueDays.length; i++) {
        if (uniqueDays[i - 1] - uniqueDays[i] === 86400000) {
          streak++;
        } else {
          break;
        }
      }
    }

    // Calculate this week
    const weekStart = today - (86400000 * 6); // past 7 days including today
    const thisWeek = sorted.filter(r => getStartOfDay(r.timestamp) >= weekStart).length;

    return { streak, total: sorted.length, thisWeek };
  }

  function updateStreakUI() {
    const stats = calculateStreak();
    
    // We kept the container id as "streak-card" but we style it as a badge
    if (stats.total > 0 && stats.streak > 0) {
      $('#streak-card').style.display = 'inline-flex';
      $('#streak-count').textContent = stats.streak;
    } else {
      $('#streak-card').style.display = 'none';
    }
  }

  // ========================
  // Tasks Logic
  // ========================
  function renderTasks() {
    const list = $('#task-list');
    list.innerHTML = '';
    
    // Extract records that have an action plan and haven't been deleted
    const tasks = [...state.records].filter(r => r.result && r.result.action && !r.actionDeleted);
    
    if (tasks.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📝</div>
          <h3>まだミッションがありません</h3>
          <p>トレーニングを完了すると、ここにアクションが追加されます。</p>
        </div>
      `;
      return;
    }

    // Sort: incomplete first, then by date descending (newest first)
    tasks.sort((a, b) => {
      const aCompleted = a.actionCompleted ? 1 : 0;
      const bCompleted = b.actionCompleted ? 1 : 0;
      if (aCompleted !== bCompleted) return aCompleted - bCompleted;
      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });

    tasks.forEach(record => {
      const li = document.createElement('li');
      li.className = `task-item ${record.actionCompleted ? 'completed' : ''}`;
      const safeAction = String(record.result.action).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const dateObj = new Date(record.timestamp);
      const dateStr = `${dateObj.getFullYear()}/${dateObj.getMonth() + 1}/${dateObj.getDate()}`;
      
      li.innerHTML = `
        <div class="task-checkbox-wrapper">
          <input type="checkbox" class="task-checkbox" data-id="${record.id}" ${record.actionCompleted ? 'checked' : ''} />
        </div>
        <div class="task-content">
          <p class="task-text">${safeAction}</p>
          <span class="task-date">${dateStr}の記録</span>
        </div>
        <button class="btn-delete-task" data-id="${record.id}" aria-label="タスクを削除" title="削除">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2M10 11v6M14 11v6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      `;
      
      const checkbox = li.querySelector('.task-checkbox');
      checkbox.addEventListener('change', (e) => {
        const isChecked = e.target.checked;
        const targetRecord = state.records.find(r => r.id === record.id);
        if (targetRecord) {
          targetRecord.actionCompleted = isChecked;
          saveRecords();
          if (isChecked) {
            li.classList.add('completed');
          } else {
            li.classList.remove('completed');
          }
        }
      });

      const deleteBtn = li.querySelector('.btn-delete-task');
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        
        // Inline confirmation UI instead of window.confirm
        li.style.background = 'rgba(255, 107, 53, 0.1)';
        li.style.borderColor = 'rgba(255, 107, 53, 0.4)';
        
        li.innerHTML = `
          <div style="width: 100%; display: flex; flex-direction: column; gap: 12px; align-items: center; justify-content: center; padding: 4px;">
            <p style="color: var(--text-primary); font-size: 0.95rem; margin: 0; font-weight: bold;">このタスクを削除しますか？</p>
            <p style="color: var(--text-muted); font-size: 0.75rem; margin: 0;">※履歴の記録自体は消えません</p>
            <div style="display: flex; gap: 16px; margin-top: 8px;">
              <button class="btn-cancel-delete" style="padding: 6px 16px; background: transparent; border: 1px solid var(--border-color); color: var(--text-primary); border-radius: var(--radius-sm); font-size: 0.85rem; cursor: pointer; transition: all 0.2s;">キャンセル</button>
              <button class="btn-confirm-delete" style="padding: 6px 16px; background: #ff6b35; border: none; color: #111; font-weight: 700; border-radius: var(--radius-sm); font-size: 0.85rem; cursor: pointer; transition: all 0.2s; box-shadow: 0 0 10px rgba(255,107,53,0.3);">削除する</button>
            </div>
          </div>
        `;

        li.querySelector('.btn-confirm-delete').addEventListener('click', () => {
          const targetRecord = state.records.find(r => r === record || (r.id && r.id === record.id));
          if (targetRecord) {
            targetRecord.actionDeleted = true;
            saveRecords();
            renderTasks();
          }
        });

        li.querySelector('.btn-cancel-delete').addEventListener('click', () => {
          renderTasks(); // Re-render to restore original state
        });
      });
      
      list.appendChild(li);
    });
  }

  function renderDashboard() {
    const stats = calculateStreak();
    
    // Summary
    $('#dash-streak').textContent = stats.streak;
    $('#dash-total').textContent = stats.total;
    $('#dash-week').textContent = stats.thisWeek;

    const subtitleText = stats.total === 0 
      ? 'まだ記録がありません。トレーニングを始めましょう！' 
      : `${stats.streak}日連続でトレーニング中！`;
    $('#dashboard-subtitle').textContent = subtitleText;

    if (stats.total === 0) {
      $('#weekly-activity').innerHTML = '<div class="dash-empty" style="grid-column: 1 / -1;">データがありません</div>';
      $('#emotion-chart').innerHTML = '<div class="dash-empty">データがありません</div>';
      $('#pattern-chart').innerHTML = '<div class="dash-empty">データがありません</div>';
      $('#monthly-trend').innerHTML = '<div class="dash-empty">データがありません</div>';
      return;
    }

    // 1. Weekly Activity
    const today = getStartOfDay(new Date());
    const weekDays = ['日', '月', '火', '水', '木', '金', '土'];
    
    let activityHtml = '';
    // Generate last 7 days ending today
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today - (i * 86400000));
      const dayName = weekDays[d.getDay()];
      const dayStart = d.getTime();
      
      const count = state.records.filter(r => getStartOfDay(r.timestamp) === dayStart).length;
      let activeClass = '';
      if (count > 0) activeClass = count >= 3 ? 'active-3' : (count === 2 ? 'active-2' : 'active-1');
      const todayClass = i === 0 ? 'today' : '';
      
      activityHtml += `
        <div class="week-day">
          <div class="week-day-dot ${activeClass} ${todayClass}">${count > 0 ? count : ''}</div>
          <div class="week-day-label">${dayName}</div>
        </div>
      `;
    }
    $('#weekly-activity').innerHTML = activityHtml;

    // 2. Emotion Frequency
    const emotionCounts = {};
    state.records.forEach(r => {
      r.emotions.forEach(e => {
        emotionCounts[e] = (emotionCounts[e] || 0) + 1;
      });
    });
    const topEmotions = Object.entries(emotionCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5); // top 5
      
    if (topEmotions.length > 0) {
      const maxCount = topEmotions[0][1];
      $('#emotion-chart').innerHTML = `<div class="bar-chart">${
        topEmotions.map(([emotion, count]) => {
          const pct = Math.max(8, (count / maxCount) * 100);
          return `
            <div class="bar-row">
              <div class="bar-label">${escapeHTML(emotion.replace(/^[^\s]+\s/, ''))}</div>
              <div class="bar-track">
                <div class="bar-fill emotion-bar" style="width: 0%" data-target-width="${pct}%"></div>
              </div>
              <div class="bar-value">${count}回</div>
            </div>
          `;
        }).join('')
      }</div>`;
    }

    // 3. Thought Pattern Detection (Based on biases found by AI)
    const patternCounts = {};
    const ALL_PATTERNS = [
      { id: 'all-or-nothing', keywords: ['白黒', '全か無か', '完璧', '極端', '0か100'] },
      { id: 'overgeneralization', keywords: ['過度な一般化', 'いつも', '絶対', 'また同じ'] },
      { id: 'mental-filter', keywords: ['心のフィルター', '悪いことばかり', 'ネガティブ'] },
      { id: 'disqualifying-positive', keywords: ['マイナス化', 'たまたま', 'どうせ'] },
      { id: 'mind-reading', keywords: ['読心術', '嫌われている', '思われている', '決めつけ'] },
      { id: 'fortune-telling', keywords: ['先読み', '失敗する', 'どうせダメ'] },
      { id: 'magnification', keywords: ['拡大解釈', '過小評価', '大げさ', '致命的'] },
      { id: 'emotional-reasoning', keywords: ['感情的決めつけ', '不安だから', '嫌な予感'] },
      { id: 'should-statements', keywords: ['すべき', 'ねばならない', '常識'] },
      { id: 'labeling', keywords: ['レッテル貼り', 'ダメ人間', '最低'] },
      { id: 'personalization', keywords: ['個人化', '私のせい', '自責'] }
    ];

    state.records.forEach(r => {
      if (r.result && r.result.bias) {
        const text = r.result.bias;
        let patternMatched = false;
        
        for (const pt of ALL_PATTERNS) {
          if (pt.keywords.some(kw => text.includes(kw))) {
            patternCounts[pt.id] = (patternCounts[pt.id] || 0) + 1;
            patternMatched = true;
          }
        }
        
        // General bias if no specific keyword matched strongly
        if (!patternMatched) {
           patternCounts['other-bias'] = (patternCounts['other-bias'] || 0) + 1;
        }
      }
    });

    const displayLabels = {
      'all-or-nothing': '白黒思考',
      'overgeneralization': '過度な一般化',
      'mental-filter': '心のフィルター',
      'disqualifying-positive': 'マイナス化思考',
      'mind-reading': '読心術(決めつけ)',
      'fortune-telling': '先読みの誤り',
      'magnification': '拡大解釈',
      'emotional-reasoning': '感情的決めつけ',
      'should-statements': 'すべき思考',
      'labeling': 'レッテル貼り',
      'personalization': '個人化(自責)',
      'other-bias': 'その他の偏り'
    };

    const topPatterns = Object.entries(patternCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
      
    if (topPatterns.length === 0) {
      $('#pattern-chart').innerHTML = '<div class="dash-empty">十分なデータがありません</div>';
    } else {
      const maxPatternCount = topPatterns[0][1];
      $('#pattern-chart').innerHTML = `<div class="bar-chart">${
        topPatterns.map(([pId, count]) => {
          const pct = Math.max(8, (count / maxPatternCount) * 100);
          return `
            <div class="bar-row">
              <div class="bar-label">${displayLabels[pId] || pId}</div>
              <div class="bar-track">
                <div class="bar-fill pattern-bar" style="width: 0%" data-target-width="${pct}%"></div>
              </div>
              <div class="bar-value">${count}件</div>
            </div>
          `;
        }).join('')
      }</div>`;
    }

    // 4. Monthly Trend
    const now = new Date();
    const trendData = [];
    const monthsToShow = 5;
    
    for (let i = monthsToShow - 1; i >= 0; i--) {
      const targetMonth = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const isCurrentMonth = i === 0;
      
      // count records in this month
      const count = state.records.filter(r => {
        const rd = new Date(r.timestamp);
        return rd.getFullYear() === targetMonth.getFullYear() && rd.getMonth() === targetMonth.getMonth();
      }).length;
      
      trendData.push({
        label: `${targetMonth.getMonth() + 1}月`,
        count,
        isCurrentMonth
      });
    }

    const maxTrendCount = Math.max(...trendData.map(d => d.count), 5); // min axis 5
    
    $('#monthly-trend').innerHTML = `<div class="trend-chart">${
      trendData.map(d => {
        const heightPct = Math.max(5, (d.count / maxTrendCount) * 100);
        return `
          <div class="trend-bar-wrapper">
            <div class="trend-count">${d.count > 0 ? d.count : ''}</div>
            <div class="trend-bar ${d.isCurrentMonth ? 'current-month' : ''}" style="height: 0%" data-target-height="${heightPct}%"></div>
            <div class="trend-label">${d.label}</div>
          </div>
        `;
      }).join('')
    }</div>`;

    // Trigger animations after a short delay
    setTimeout(() => {
      $$('.bar-fill').forEach(el => el.style.width = el.dataset.targetWidth);
      $$('.trend-bar').forEach(el => el.style.height = el.dataset.targetHeight);
    }, 50);
  }

  const emotionEmojiMap = {
    '怒り': '😤',
    '悲しみ': '😢',
    '不安': '😰',
    '焦り': '😣',
    '悔しさ': '😖',
    '恐怖': '😨',
    '落胆': '😞',
    '嫉妬': '😒',
    '罪悪感': '😔',
    '孤独感': '🥺',
    '劣等感': '😓',
    '混乱': '🤯'
  };

  function getEmotionWithEmoji(emotionName) {
    const emoji = emotionEmojiMap[emotionName] || '💡';
    return `${emoji} ${emotionName}`;
  }

  function renderHistory() {
    const list = $('#history-list');
    const empty = $('#history-empty');
    const count = $('#history-count');

    if (state.records.length === 0) {
      list.style.display = 'none';
      empty.style.display = 'flex';
      count.textContent = '';
      return;
    }

    list.style.display = 'flex';
    empty.style.display = 'none';
    count.textContent = `${state.records.length}件の記録`;

    list.innerHTML = state.records
      .map(
        (r) => `
      <div class="history-item" data-id="${r.id}">
        <div class="history-date">${formatDate(r.timestamp)}</div>
        <div class="history-event">${escapeHTML(r.event)}</div>
        <div class="history-emotions">
          ${r.emotions.map((e) => `<span class="history-emotion-tag">${escapeHTML(getEmotionWithEmoji(e))}</span>`).join('')}
        </div>
      </div>
    `
      )
      .join('');

    // Bind click
    $$('.history-item').forEach((item) => {
      item.addEventListener('click', () => {
        const record = state.records.find((r) => r.id === item.dataset.id);
        if (record) showHistoryDetail(record);
      });
    });
  }

  let currentDetailId = null;

  function showHistoryDetail(record) {
    currentDetailId = record.id;
    $('#detail-date').textContent = formatDate(record.timestamp);

    let emotionSummary = record.emotions.map(e => getEmotionWithEmoji(e)).join('、');
    if (record.emotionText) {
      emotionSummary += (emotionSummary ? '、' : '') + record.emotionText;
    }

    $('#detail-input-summary').innerHTML = `
      <strong>出来事</strong>
      <p>${escapeHTML(record.event)}</p>
      <strong style="margin-top:12px;">感情</strong>
      <p>${escapeHTML(emotionSummary)}</p>
    `;

    const r = record.result;
    $('#detail-decompose').innerHTML = `
      <p><strong>事実:</strong> ${escapeHTML(r.decompose.fact)}</p>
      <p><strong>感情:</strong> ${escapeHTML(r.decompose.emotion)}</p>
      <p><strong>解釈:</strong> ${escapeHTML(r.decompose.interpretation)}</p>
    `;
    $('#detail-bias').innerHTML = `<p>${escapeHTML(r.bias)}</p>`;
    $('#detail-reframe').innerHTML = `<ul>${r.reframes.map((x) => `<li>${escapeHTML(x)}</li>`).join('')}</ul>`;
    $('#detail-action').innerHTML = `<p>💪 ${escapeHTML(r.action)}</p>`;

    showView('historyDetail');
  }

  function deleteCurrentRecord() {
    if (!currentDetailId) return;

    state.records = state.records.filter((r) => r.id !== currentDetailId);
    saveRecords();
    currentDetailId = null;
    showToast('記録を削除しました');
    renderHistory();
    goBack();
  }

  // ========================
  // Settings UI
  // ========================
  function autoDetectProvider(apiKey) {
    if (!apiKey) return;
    const key = apiKey.trim();
    if (key.startsWith('AIza')) {
      state.settings.provider = 'gemini';
      $('#select-provider').value = 'gemini';
      toggleModelSettings();
    } else if (key.startsWith('sk-')) {
      state.settings.provider = 'openai';
      $('#select-provider').value = 'openai';
      toggleModelSettings();
    }
  }

  function loadSettingsUI() {
    $('#select-provider').value = state.settings.provider;
    $('#input-api-key').value = state.settings.apiKey;
    $('#select-model').value = state.settings.model;
    $('#select-gemini-model').value = state.settings.geminiModel;
    toggleModelSettings();
    $('#settings-status').textContent = '';
  }

  function toggleModelSettings() {
    const provider = state.settings.provider;
    $('#openai-model-setting').style.display = provider === 'openai' ? 'block' : 'none';
    $('#gemini-model-setting').style.display = provider === 'gemini' ? 'block' : 'none';
  }

  function showSettingsStatus(message, type) {
    const el = $('#settings-status');
    el.textContent = message;
    el.className = 'settings-status ' + type;
    setTimeout(() => {
      el.textContent = '';
      el.className = 'settings-status';
    }, 5000);
  }

  async function testAPIConnection() {
    const { provider, apiKey, model, geminiModel } = state.settings;
    if (!apiKey) {
      showSettingsStatus('❌ APIキーが入力されていません', 'error');
      return;
    }

    // Save first
    autoDetectProvider(apiKey);
    saveSettings();

    showSettingsStatus('🔄 接続テスト中...', 'info');
    const btn = $('#btn-test-api');
    btn.disabled = true;

    try {
      if (state.settings.provider === 'gemini') {
        // Try simple Gemini call
        const testModel = state.settings.geminiModel || 'gemini-3-flash';
        const modelsToTry = [testModel, 'gemini-3-flash', 'gemini-3-flash-preview', 'gemini-3.1-flash-lite-preview'];
        const tried = new Set();
        let success = false;

        for (const m of modelsToTry) {
          if (tried.has(m)) continue;
          tried.add(m);

          const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;
          try {
            const resp = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: 'Say hello in Japanese in one word.' }] }],
                generationConfig: { maxOutputTokens: 20 },
              }),
            });

            if (resp.ok) {
              const data = await resp.json();
              const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
              showSettingsStatus(`✅ 接続成功！ (${m}) AI応答: "${text.trim().substring(0, 30)}"`, 'success');
              // Update to working model
              state.settings.geminiModel = m;
              $('#select-gemini-model').value = m;
              saveSettings();
              success = true;
              break;
            } else {
              const err = await resp.json().catch(() => ({}));
              const msg = err?.error?.message || '';
              if (msg.includes('API key')) {
                showSettingsStatus('❌ APIキーが無効です。Google AI Studioで再取得してください。', 'error');
                success = true; // stop trying
                break;
              }
              console.warn(`[Test] Model ${m} failed:`, msg);
            }
          } catch (e) {
            console.warn(`[Test] Model ${m} error:`, e.message);
          }
        }

        if (!success) {
          showSettingsStatus('❌ 接続失敗。APIキーを確認してください。', 'error');
        }
      } else {
        // OpenAI test
        const resp = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({
            model: model || 'gpt-4o-mini',
            messages: [{ role: 'user', content: 'Say hello in Japanese in one word.' }],
            max_tokens: 20,
          }),
        });

        if (resp.ok) {
          const data = await resp.json();
          const text = data.choices?.[0]?.message?.content || '';
          showSettingsStatus(`✅ 接続成功！ AI応答: "${text.trim().substring(0, 30)}"`, 'success');
        } else {
          const err = await resp.json().catch(() => ({}));
          showSettingsStatus('❌ ' + (err?.error?.message || 'API接続エラー'), 'error');
        }
      }
    } catch (e) {
      showSettingsStatus('❌ ネットワークエラー: ' + e.message, 'error');
    } finally {
      btn.disabled = false;
    }
  }

  function exportData() {
    const data = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      records: state.records,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `thinking-trainer-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('データをエクスポートしました');
  }

  function clearAllData() {
    if (!confirm('全てのデータを削除しますか？この操作は取り消せません。')) return;
    if (!confirm('本当に削除しますか？')) return;

    state.records = [];
    saveRecords();
    showToast('全データを削除しました');
  }

  // ========================
  // Utilities
  // ========================
  function escapeHTML(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function formatDate(isoStr) {
    const d = new Date(isoStr);
    const year = d.getFullYear();
    const month = (d.getMonth() + 1).toString().padStart(2, '0');
    const day = d.getDate().toString().padStart(2, '0');
    const hours = d.getHours().toString().padStart(2, '0');
    const mins = d.getMinutes().toString().padStart(2, '0');
    return `${year}/${month}/${day} ${hours}:${mins}`;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.style.display = 'block';
    requestAnimationFrame(() => {
      toast.classList.add('show');
    });
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => {
        toast.style.display = 'none';
      }, 300);
    }, 2500);
  }

  // ========================
  // Start
  // ========================
  document.addEventListener('DOMContentLoaded', init);
})();
