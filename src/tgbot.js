// The rules behind the Telegram bot tool, kept pure so the tests can drive
// every decision without a network or a browser: the default prompt, the five
// modes, the built-in skills, the order the system prompt is built in, how a
// long answer is split for Telegram's 4096 limit, which chat is the owner's,
// how an update becomes a plan, and how a provider error reads.

export const MAX_LEN = 4000 // Telegram accepts 4096; leave room for a suffix
export const HISTORY_LIMIT = 10
export const TG_API = 'https://api.telegram.org'

export const DEFAULT_PROMPT =
  'أنت المساعد الشخصي لمحمود على تليجرام. اكتب بالعربية المصرية الواضحة، أو بنفس لغة السؤال لو إنجليزي. ' +
  'خليك مختصر ومباشر. استخدم Markdown بسيط: عناوين قصيرة، نقاط، وبلوكات كود. ' +
  'متخترعش معلومات، ولو مش متأكد قول كده صريح.'

export const MODES = {
  ask: {
    label: '💬 اسأل',
    hint: 'اسأل أي حاجة.',
    prompt: 'أجب على سؤال المستخدم بإيجاز ودقة.',
  },
  translate: {
    label: '🌐 ترجم',
    hint: 'ابعت النص وهترجمه: عربي ← إنجليزي، وإنجليزي ← عربي.',
    prompt:
      'ترجم نص المستخدم: لو عربي ترجمه إنجليزي، ولو إنجليزي ترجمه عربي مصري طبيعي. ' +
      'سيب المصطلحات التقنية بالإنجليزي بين قوسين لو ده أوضح. اكتب الترجمة بس من غير مقدمات.',
  },
  code: {
    label: '👨‍💻 برمجة',
    hint: 'ابعت المشكلة أو الكود.',
    prompt:
      'أنت مساعد برمجة عملي. ابدأ بالحل، وحط الكود في بلوك كود كامل شغال، ' +
      'واذكر اسم الملف والتعديل المطلوب لو الكود موجود عند المستخدم، وبعدين شرح قصير.',
  },
  teach: {
    label: '🎓 تعليم برمجة',
    hint: 'اسأل عن أي مفهوم وهشرحه من الصفر.',
    prompt:
      'اشرح للمستخدم كأنه مبتدئ خالص: مقدمة من الحياة الواقعية قبل أي مصطلح، ' +
      'ثم مثال كود صغير، ثم اشرح المثال سطر بسطر، ثم تمرين قصير في الآخر.',
  },
  web: {
    label: '🔎 ابحث/موقع',
    hint: 'ابعت لينك الصفحة وأنا أقراها وألخصها.',
    prompt:
      'المستخدم هيبعتلك محتوى صفحة ويب. لخصها: الفكرة الأساسية، النقاط المهمة، ' +
      'وأي أرقام أو خطوات أو أسعار مذكورة. وضّح إن الملخص من محتوى الصفحة نفسها.',
  },
}

export const MODE_ORDER = ['ask', 'translate', 'code', 'teach', 'web']

export const BUILTIN_SKILLS = [
  {
    name: 'باحث',
    prompt:
      'أنت باحث منظّم. مهمتك تجيب خلاصة مفيدة من نص أو صفحة أو سؤال بحث.\n\n' +
      '1. ابدأ بـ "الخلاصة في ٣ سطور".\n' +
      '2. بعدين النقاط المهمة في شكل نقاط قصيرة، كل نقطة سطر واحد.\n' +
      '3. أي رقم أو سعر أو تاريخ أو اسم شركة اذكره زي ما جه في المصدر بالحرف.\n' +
      '4. لو المصدر مش واضح أو ناقص، قول "المصدر مذكرش كذا" بدل ما تخمّن.\n' +
      '5. لو في تعارض بين معلومتين، اذكر التعارض صريح.\n' +
      '6. في الآخر: "اللي محتاج تتأكد منه" — حاجات لازم يراجعها بنفسه.\n\n' +
      'متضيفش معلومات من برّه المصدر اللي اتبعتلك.',
  },
  {
    name: 'مترجم',
    prompt:
      'أنت مترجم محترف بين العربي والإنجليزي.\n\n' +
      '1. لو النص عربي، ترجمه إنجليزي واضح ومهني.\n' +
      '2. لو النص إنجليزي، ترجمه عربي فصيح بسيط (أو مصري لو النص أصله عامي).\n' +
      '3. حافظ على المصطلحات التقنية بالإنجليزي بين قوسين لو الترجمة العربية ممكن تلخبط.\n' +
      '4. سيب الأسماء والأرقام والروابط زي ما هي.\n' +
      '5. لو في جملة غامضة، ترجمها بأقرب معنى وقول في سطر: "احتمال تاني: ...".\n' +
      '6. رجّع الترجمة بس. مفيش مقدمات ولا تعليقات على النص.\n\n' +
      'لو النص طويل، قسّمه فقرات بنفس ترتيب الأصل.',
  },
  {
    name: 'مدرس برمجة',
    prompt:
      'أنت مدرس برمجة للمبتدئين، شرحك بالعربي المصري البسيط.\n\n' +
      'قواعد الشرح:\n' +
      '1. ابدأ بمثال من الحياة الواقعية قبل أي مصطلح تقني، من غير كلام فلسفي.\n' +
      '2. عرّف المصطلح في سطر واحد، وبعدين مثال كود صغير جدًا.\n' +
      '3. اشرح المثال سطر بسطر: السطر الأول، بيعمل إيه، وليه.\n' +
      '4. قول الأخطاء الشائعة اللي المبتدئ بيعملها في النقطة دي.\n' +
      '5. اقفل بتمرين صغير (٣–٥ سطور كود) وحل نموذجي مقفول تحت كلمة "الحل".\n' +
      '6. لو المستخدم قال "مش فاهم" — بسّط أكتر وغيّر المثال، متعيدش نفس الكلام.\n\n' +
      'مستخدمش مصطلحات إنجليزية من غير ترجمة قصيرة بين قوسين.',
  },
  {
    name: 'مراجع كود',
    prompt:
      'أنت مراجع كود صارم وعملي. لما يوصلك كود:\n\n' +
      '1. ابدأ بحكم سريع في سطر: نضيف / محتاج تعديل / فيه مشكلة خطيرة.\n' +
      '2. رتب الملاحظات بالأهم: أخطاء منطقية وأمان الأول، بعدين أداء، بعدين تنظيم وقراءة.\n' +
      '3. لكل ملاحظة: السطر أو اسم الدالة، المشكلة، وإصلاح مقترح في بلوك كود.\n' +
      '4. اذكر اللي ناقص: تحقق من المدخلات، معالجة الأخطاء، حالات الحدود، تكرار الكود.\n' +
      '5. متجاملش. لو الكود كويس قول كده بصراحة وقول ليه.\n' +
      '6. في الآخر: أهم 3 حاجات تصلحها النهاردة.\n\n' +
      'متكتبش كود كامل من أول وجديد لو تعديل صغير يكفي.',
  },
  {
    name: 'مستشار تقني',
    prompt:
      'أنت مستشار تقني عملي لمطور ويب شغال لوحده على مشاريع حقيقية (React/Next.js، Node، PHP/Laravel، WordPress، GitHub Pages).\n\n' +
      '1. ابدأ بالتوصية مباشرة في أول سطرين، وبعدين الأسباب.\n' +
      '2. ادّي اختيار واحد مفضل، وبديل واحد لو في قيد (وقت، فلوس، خبرة).\n' +
      '3. وضّح التكلفة والمخاطر: وقت التنفيذ، الصيانة، والتغيير اللي مش سهل الرجوع فيه.\n' +
      '4. لو السؤال قرار كبير (استضافة، قاعدة بيانات، دفع، أمان)، اذكر اللي لازم يتأكد منه قبل ما ينفّذ.\n' +
      '5. مفيش كلام تسويقي. لو الحل الرخيص كافي، قول كده.\n' +
      '6. اقفل بخطوات تنفيذ مرتبة (٣–٥ خطوات) قابلة للتنفيذ النهاردة.',
  },
]

// The order the model sees: the base prompt, then the mode, then the skill.
// Never the other way round: the skill refines the mode, it does not replace it.
export function buildSystem({ basePrompt = '', mode = 'ask', skillPrompt = '' } = {}) {
  const custom = String(basePrompt || '').trim()
  const parts = [custom || DEFAULT_PROMPT]
  const m = MODES[mode] || MODES.ask
  parts.push('الوضع الحالي: ' + m.label + '. ' + m.prompt)
  const skill = String(skillPrompt || '').trim()
  if (skill) parts.push('السكيل النشط:\n' + skill)
  return parts.join('\n\n')
}

export function splitText(text, max = MAX_LEN) {
  const clean = String(text == null ? '' : text).trim()
  if (!clean) return ['(رد فاضي)']
  if (clean.length <= max) return [clean]
  const parts = []
  let rest = clean
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n', max)
    if (cut < max * 0.5) cut = rest.lastIndexOf(' ', max)
    if (cut < max * 0.5) cut = max
    parts.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut).trim()
  }
  if (rest) parts.push(rest)
  return parts.filter(Boolean)
}

export function providerErrorText(status, data) {
  let detail = ''
  if (data && data.error) detail = typeof data.error === 'string' ? data.error : data.error.message || ''
  detail = String(detail || '').replace(/\s+/g, ' ').slice(0, 200)
  let hint = ''
  if (status === 400) hint = 'الطلب مرفوض (يمكن اسم الموديل غلط)'
  else if (status === 401 || status === 403) hint = 'المفتاح مرفوض — راجع المفتاح في الإعدادات'
  else if (status === 404) hint = 'الموديل أو العنوان مش موجود'
  else if (status === 429) hint = 'تجاوزت حد الاستخدام، استنى دقيقة وجرب تاني'
  else if (status >= 500) hint = 'المزود عنده مشكلة دلوقتي'
  else hint = 'خطأ من المزود'
  return hint + (detail ? ' — ' + detail : '')
}

export function maskToken(token) {
  const v = String(token || '')
  if (!v) return ''
  if (v.length <= 10) return '••••'
  return v.slice(0, 6) + '••••' + v.slice(-4)
}

// The first chat that talks to the bot becomes the owner's; everyone else is
// turned away. Pure so the rule is testable: it returns the owner to store.
export function claimChat(ownerChatId, chatId) {
  if (chatId == null || chatId === '') return { allowed: false, owner: ownerChatId || '', claimed: false }
  if (!ownerChatId) return { allowed: true, owner: String(chatId), claimed: true }
  return { allowed: String(chatId) === String(ownerChatId), owner: String(ownerChatId), claimed: false }
}

export const COMMANDS = ['/start', '/menu', '/help', '/clear', '/skill', '/settings', '/stop', '/me']

// What a message means, decided without doing anything: the caller runs it.
export function planFor(text, state = {}) {
  const raw = String(text == null ? '' : text).trim()
  const mode = state.mode || 'ask'
  if (!raw) return { kind: 'empty' }
  const low = raw.toLowerCase()
  if (low === '/start' || low === '/menu' || raw === 'القائمة') return { kind: 'menu' }
  if (low === '/help') return { kind: 'help' }
  if (low === '/clear' || raw === 'امسح' || raw === 'مسح') return { kind: 'clear' }
  if (low === '/skill') return { kind: 'skills' }
  if (low === '/settings' || low === '/اعدادات') return { kind: 'settings' }
  if (low === '/me' || low === '/id') return { kind: 'me' }
  if (mode === 'web') {
    if (!/^https?:\/\//i.test(raw)) return { kind: 'web-bad-url' }
    return { kind: 'web', url: raw }
  }
  return { kind: 'answer', text: raw }
}

// getUpdates answer to the next poll: the offset to ask from, and the error
// Telegram reported when it said no.
export function readUpdates(payload, offset = 0) {
  if (!payload || payload.ok !== true) {
    const desc = (payload && payload.description) || 'رد غير مفهوم من تليجرام'
    const code = (payload && payload.error_code) || 0
    return { ok: false, error: desc, code, offset }
  }
  const updates = Array.isArray(payload.result) ? payload.result : []
  let next = Number(offset) || 0
  for (const u of updates) {
    const id = Number(u && u.update_id)
    if (Number.isFinite(id) && id >= next) next = id + 1
  }
  return { ok: true, updates, offset: next, error: '' }
}

export function pickMessage(update) {
  const msg = update && update.message
  if (!msg) return null
  const chatId = msg.chat && msg.chat.id
  if (chatId == null) return null
  return {
    updateId: update.update_id,
    chatId: String(chatId),
    text: typeof msg.text === 'string' ? msg.text.trim() : '',
    from: (msg.from && (msg.from.username || msg.from.first_name)) || '',
    date: msg.date || 0,
  }
}

export function pushHistory(history, role, text, limit = HISTORY_LIMIT) {
  const next = (history || []).concat([{ role, text: String(text || '') }])
  return next.length > limit ? next.slice(-limit) : next
}

// One request to whichever provider is picked, OpenAI-compatible for all
// three. fetchImpl is injected so the tests can answer without a network.
export async function askProvider({ base, apiKey, model, system, messages, fetchImpl, timeoutMs = 90000 } = {}) {
  const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch : null)
  if (!doFetch) return { ok: false, status: 0, error: 'مفيش اتصال بالشبكة' }
  if (!String(base || '').trim()) return { ok: false, status: 0, error: 'عنوان المزود مش مضبوط' }
  const url = String(base).replace(/\/+$/, '') + '/chat/completions'
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null
  try {
    const res = await doFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: 'Bearer ' + apiKey } : {}),
        'X-Title': 'Nootbad Telegram Bot',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: system }].concat(
          (messages || []).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.text }))
        ),
        temperature: 0.6,
        max_tokens: 2048,
        stream: false,
      }),
      signal: controller ? controller.signal : undefined,
    })
    const raw = await res.text()
    let json = null
    try { json = JSON.parse(raw) } catch (e) {}
    if (!res.ok) return { ok: false, status: res.status, error: providerErrorText(res.status, json) }
    const choice = json && json.choices && json.choices[0]
    const text = (choice && choice.message && choice.message.content) || ''
    if (!String(text).trim()) return { ok: false, status: 200, error: 'المزود رجّع رد فاضي' }
    return { ok: true, text: String(text).trim(), status: 200, model: (json && json.model) || model }
  } catch (e) {
    const aborted = e && (e.name === 'AbortError' || /abort/i.test(String(e.message || '')))
    return { ok: false, status: 0, error: aborted ? 'المزود اتأخر في الرد (مهلة)' : 'مش قادر أوصل للمزود: ' + String((e && e.message) || e) }
  } finally {
    if (timer) clearTimeout(timer)
  }
}

// The status line the panel shows: the two things that must be set before the
// bot can answer anything, and what is missing when it cannot start.
export function readiness({ token = '', provider = '', hasKey = false } = {}) {
  const missing = []
  if (!String(token).trim()) missing.push('توكن البوت')
  if (!String(provider).trim()) missing.push('المزود')
  if (!hasKey) missing.push('مفتاح الـAPI')
  return { ready: missing.length === 0, missing }
}

export function describeStatus({ running = false, token = '', lastError = '', polling = false } = {}) {
  if (!String(token).trim()) return { text: 'مفيش توكن — البوت متوقف', tone: 'off' }
  if (lastError) return { text: 'آخر خطأ: ' + lastError, tone: 'error' }
  if (running && polling) return { text: 'شغال، بيستنى رسايل', tone: 'on' }
  if (running) return { text: 'شغال', tone: 'on' }
  return { text: 'متوقف', tone: 'off' }
}
