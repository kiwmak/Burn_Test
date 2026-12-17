(function(global){
  const STORAGE_KEY = 'burnqc_language_v1';
  const messages = {
    vi: {
      'language.label': 'Ngôn ngữ',
      'stats.total': 'Tổng test',
      'stats.pending': 'Pending',
      'stats.pass': 'Pass',
      'stats.fail': 'Fail',
      'nav.group.navigation': 'Điều hướng',
      'nav.group.catalog': 'Danh mục',
      'nav.group.operations': 'Nghiệp vụ',
      'nav.group.admin': 'Quản trị',
      'nav.home': 'Trang chủ',
      'nav.tests': 'Nhật ký test đốt',
      'nav.photos': 'Ảnh test',
      'nav.weekly': 'Tổng hợp tuần',
      'nav.products': 'Sản phẩm',
      'nav.master': 'Khách hàng / PO',
      'nav.customerPhotos': 'Ảnh khách kiểm',
      'nav.inspectionSchedule': 'Lịch kiểm hàng',
      'nav.sampleTests': 'Test đốt hàng mẫu',
      'nav.saveFile': 'Lưu tài liệu',
      'nav.burnCalculator': 'Tính thời gian đốt',
      'nav.reportTemplates': 'Mẫu báo cáo',
      'nav.burnGuide': 'Hướng dẫn đánh giá',
      'nav.settings': 'Cài đặt',
      'nav.changePassword': 'Đổi mật khẩu',
      'auth.guest': 'Khách',
      'auth.login': 'Đăng nhập',
      'auth.logout': 'Đăng xuất'
    },
    en: {
      'language.label': 'Language',
      'stats.total': 'Total tests',
      'stats.pending': 'Pending',
      'stats.pass': 'Pass',
      'stats.fail': 'Fail',
      'nav.group.navigation': 'Navigation',
      'nav.group.catalog': 'Catalog',
      'nav.group.operations': 'Operations',
      'nav.group.admin': 'Administration',
      'nav.home': 'Home',
      'nav.tests': 'Burn Test Log',
      'nav.photos': 'Test Photos',
      'nav.weekly': 'Weekly Summary',
      'nav.products': 'Products',
      'nav.master': 'Customers / POs',
      'nav.customerPhotos': ' Inspection Photos',
      'nav.inspectionSchedule': 'Inspection Schedule',
      'nav.sampleTests': 'Sample Burn Tests',
      'nav.saveFile': 'Save file',
      'nav.burnCalculator': 'Burn Time Calculator',
      'nav.reportTemplates': 'Report Templates',
      'nav.burnGuide': 'Evaluation Guide',
      'nav.settings': 'Settings',
      'nav.changePassword': 'Change Password',
      'auth.guest': 'Guest',
      'auth.login': 'Sign in',
      'auth.logout': 'Sign out'
    },
    zh: {
      'language.label': '语言',
      'stats.total': '测试总数',
      'stats.pending': '待处理',
      'stats.pass': '通过',
      'stats.fail': '未通过',
      'nav.group.navigation': '导航',
      'nav.group.catalog': '目录',
      'nav.group.operations': '业务',
      'nav.group.admin': '管理',
      'nav.home': '首页',
      'nav.tests': '燃烧测试记录',
      'nav.photos': '测试照片',
      'nav.weekly': '每周汇总',
      'nav.products': '产品',
      'nav.master': '客户 / PO',
      'nav.customerPhotos': '客户检验照片',
      'nav.inspectionSchedule': '验货日程',
      'nav.sampleTests': '样品燃烧测试',
       'nav.saveFile': '保存文件',
      'nav.burnCalculator': '燃烧时间计算器',
      'nav.reportTemplates': '报告模板',
      'nav.burnGuide': '评估指南',
      'nav.settings': '设置',
      'nav.changePassword': '修改密码',
      'auth.guest': '访客',
      'auth.login': '登录',
      'auth.logout': '退出登录'
    }
  };
  const languages = Object.keys(messages);
  const ATTRIBUTES = ['title','placeholder','aria-label','alt'];
  const ATTRIBUTE_SELECTOR = '[data-i18n],' + ATTRIBUTES.map(a => `[${a}]`).join(',');
  const VI_RE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
  const LOANWORDS = new Set(['test','import','backup','restore','log','server','checklist','video','camera','file','upload','copy','size','wick','logo','database','audit','tem','pdf','excel','zip','html','png','jpg','xlsx','xls','mm','min','max','or','and']);
  const sourceText = new WeakMap();
  const renderedText = new WeakMap();
  const attributeState = new WeakMap();
  let currentLanguage = readPreferredLanguage();
  let engine = null;

  function readPreferredLanguage(){
    try{
      const saved = global.localStorage.getItem(STORAGE_KEY);
      return saved && Object.prototype.hasOwnProperty.call(messages, saved) ? saved : 'vi';
    }catch(error){
      console.warn('Could not read the saved language preference.', error);
      return 'vi';
    }
  }

  function translateKey(key){
    return messages[currentLanguage][key] || messages.vi[key] || key;
  }

  /* ------------------------------------------------------------------ *
   * Phrase engine.
   * The catalog is keyed by the Vietnamese source text. A phrase is
   * resolved in this order:
   *   1. exact match
   *   2. exact match after removing leading symbols/emoji and trailing
   *      punctuation ("✓ Đã lưu." -> "Đã lưu")
   *   3. templates with {n} (number) / {s} (any text) placeholders
   *   4. composite: known catalog fragments replaced inside a longer
   *      string (used for text built from several pieces, e.g. error
   *      messages "Lỗi xuất báo cáo: " + server message)
   * ------------------------------------------------------------------ */
  function escapeRegExp(text){
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function buildEngine(){
    const catalog = global.AppI18nCatalog || {};
    const exact = new Map();
    const templates = [];
    const fragments = [];
    Object.keys(catalog).forEach(key => {
      const entry = catalog[key];
      if(!entry) return;
      const normalizedKey = key.normalize('NFC');
      if(/\{[ns]\}/.test(normalizedKey)){
        const pattern = normalizedKey
          .split(/(\{[ns]\})/)
          .map(part => part === '{n}' ? '(\\d[\\d.,]*)' : part === '{s}' ? '(.+?)' : escapeRegExp(part))
          .join('');
        templates.push({ regex:new RegExp(`^${pattern}$`, 'u'), entry, length:normalizedKey.length });
      }else{
        exact.set(normalizedKey, entry);
        if(normalizedKey.length >= 2 && VI_RE.test(normalizedKey)) fragments.push(normalizedKey);
      }
    });
    templates.sort((a, b) => b.length - a.length);
    fragments.sort((a, b) => b.length - a.length);
    const guard = key => {
      const before = /^[\p{L}\p{N}]/u.test(key) ? '(?<![\\p{L}\\p{N}])' : '';
      const after = /[\p{L}\p{N}]$/u.test(key) ? '(?![\\p{L}\\p{N}])' : '';
      return before + escapeRegExp(key) + after;
    };
    const fragmentRegex = fragments.length
      ? new RegExp(`(?:${fragments.map(guard).join('|')})`, 'gu')
      : null;
    return { exact, templates, fragmentRegex };
  }

  function getEngine(){
    if(!engine) engine = buildEngine();
    return engine;
  }

  function mapTrailing(trail){
    let value = trail.replace(/\.\.\./g, '…');
    if(currentLanguage === 'zh'){
      value = value.replace(/\.(?=\s*$)/, '。').replace(/:/g, '：').replace(/!/g, '！').replace(/\?/g, '？');
    }
    return value;
  }

  function fromEntry(entry){
    return entry && entry[currentLanguage] ? entry[currentLanguage] : null;
  }

  function fillTemplate(template, captures){
    let index = 0;
    return template.replace(/\{[ns]\}/g, () => {
      const value = captures[index++];
      return value === undefined ? '' : value;
    });
  }

  function translateCore(core, depth){
    const { exact, templates } = getEngine();
    const direct = fromEntry(exact.get(core));
    if(direct) return direct;
    for(const item of templates){
      const match = core.match(item.regex);
      if(!match) continue;
      const template = fromEntry(item.entry);
      if(!template) continue;
      const captures = match.slice(1).map(value => depth < 3 && VI_RE.test(value) ? translateText(value, depth + 1, false) : value);
      return fillTemplate(template, captures);
    }
    return null;
  }

  // Composite text keeps ASCII punctuation from the source; use Chinese
  // punctuation after Chinese characters.
  function polishChinese(value){
    if(currentLanguage !== 'zh') return value;
    return value
      .replace(/([\u4e00-\u9fff]):(?=\s|$)\s*/g, '$1：')
      .replace(/([\u4e00-\u9fff])\?/g, '$1？')
      .replace(/([\u4e00-\u9fff])\.(?=\s|$)/g, '$1。');
  }

  let lastPath = '';
  function translateComposite(text, loose){
    const { fragmentRegex, exact } = getEngine();
    if(!fragmentRegex) return null;
    let replaced = 0;
    let result = text.replace(fragmentRegex, matched => {
      const value = fromEntry(exact.get(matched));
      if(!value) return matched;
      replaced += 1;
      return value;
    });
    if(!replaced) return null;
    // For on-screen text only accept a composite result when every Vietnamese
    // word was covered, so user-entered data is never half translated.
    lastPath = 'composite';
    result = polishChinese(result);
    if(!loose){
      if(VI_RE.test(result)) return null;
      // Vietnamese words written without diacritics ("cong") are not caught
      // above, so any unmatched lowercase word that is not a common loanword
      // also rejects the composite.
      const leftover = text.replace(fragmentRegex, ' ');
      const words = leftover.match(/(?<![\p{L}\p{N}_])[a-z]{2,}(?![\p{L}\p{N}_])/gu) || [];
      if(words.some(word => !LOANWORDS.has(word))) return null;
    }
    return result;
  }

  function normalizeSource(source){
    return source.normalize('NFC').replace(/[\s\u00a0]+/g, ' ').trim();
  }

  // Splits "✓ Đã lưu." into the symbols before the text, the text itself and
  // the punctuation after it.
  function splitPhrase(text){
    const match = text.match(/^([^\p{L}\p{N}{(\[“"']*)([\s\S]*?)([\s.…:!?*—–-]*)$/u);
    return match ? { lead:match[1], core:match[2], trail:match[3] } : { lead:'', core:text, trail:'' };
  }

  function translateText(source, depth, loose){
    const text = normalizeSource(source);
    if(!text) return source;
    const { exact } = getEngine();
    let result = fromEntry(exact.get(text));
    const parts = splitPhrase(text);
    if(!result && parts.core && (parts.lead || parts.trail)){
      const core = translateCore(parts.core, depth);
      if(core) result = parts.lead + core + mapTrailing(parts.trail);
    }
    if(!result) result = translateCore(text, depth);
    if(!result) result = translateSegments(text, depth, loose);
    if(!result) result = translateComposite(text, loose);
    return result || source.trim();
  }

  // "Đã lưu 3 · còn 2 ảnh" -> translate every segment between separators.
  function translateSegments(text, depth, loose){
    if(depth > 2 || !/\s[·•|]\s/.test(text)) return null;
    const pieces = text.split(/(\s[·•|]\s)/);
    let changed = false;
    const out = pieces.map((piece, index) => {
      if(index % 2 === 1 || !VI_RE.test(piece)) return piece;
      const value = translateText(piece, depth + 1, loose);
      if(value !== piece) changed = true;
      return value;
    });
    if(!changed) return null;
    const joined = out.join('');
    if(!loose && VI_RE.test(joined)) return null;
    return polishChinese(joined);
  }

  function translatePhrase(source, options){
    lastPath = '';
    if(currentLanguage === 'vi' || typeof source !== 'string') return source;
    if(!VI_RE.test(source) && !/[A-Za-z]/.test(source)) return source;
    const loose = Boolean(options && options.loose);
    const leading = source.match(/^\s*/)[0];
    const trailing = source.match(/\s*$/)[0];
    const translated = translateText(source, 0, loose);
    return translated === source.trim() ? source : leading + translated + trailing;
  }

  // Dialog text (alert/confirm/prompt) may be several lines and may embed
  // server messages, so partially translated lines are acceptable there.
  function translateDialogText(message){
    if(currentLanguage === 'vi') return message;
    if(typeof message !== 'string' || !VI_RE.test(message)) return message;
    const text = message;
    return text.split('\n').map(line => translatePhrase(line, { loose:true })).join('\n');
  }

  function installDialogs(){
    ['alert','confirm','prompt'].forEach(name => {
      const native = global[name];
      if(typeof native !== 'function' || native.__i18nWrapped) return;
      const wrapped = function(message, ...rest){
        return native.call(global, arguments.length ? translateDialogText(message) : message, ...rest);
      };
      wrapped.__i18nWrapped = true;
      global[name] = wrapped;
    });
  }

  function shouldSkipTextNode(node){
    const element = node.parentElement;
    if(!element || element.closest('script,style,textarea,input,[contenteditable="true"],[data-i18n-ignore],[data-user-data],[data-i18n]')) return true;
    const option = element.closest('option');
    if(option && !option.closest('select[data-i18n-options]') && option.getAttribute('value') !== '') return true;
    if(element.closest('.mono,.product-code-cell,.product-code-btn')) return true;
    return false;
  }

  // Cells of data tables hold user data. Only text that is exactly a known
  // interface phrase (empty states, "Chưa kết thúc", ...) is translated there.
  function isDataTableText(node){
    const element = node.parentElement;
    const dataRow = element && element.closest('tbody');
    return Boolean(dataRow && !element.closest('button,.module-empty,.empty-state'));
  }

  function translateTextNode(node){
    if(shouldSkipTextNode(node)) return;
    if(!sourceText.has(node) || (renderedText.has(node) && node.nodeValue !== renderedText.get(node))){
      sourceText.set(node, node.nodeValue);
    }
    const original = sourceText.get(node);
    let translated;
    if(isDataTableText(node)){
      const text = normalizeSource(original);
      const { exact } = getEngine();
      const parts = splitPhrase(text);
      translated = fromEntry(exact.get(text));
      if(!translated && parts.core && (parts.lead || parts.trail)){
        const core = fromEntry(exact.get(parts.core));
        if(core) translated = parts.lead + core + mapTrailing(parts.trail);
      }
      if(!translated) translated = original.trim();
    }else{
      translated = translatePhrase(original.trim());
    }
    if(translated !== original.trim()){
      const leading = original.match(/^\s*/)[0];
      const trailing = original.match(/\s*$/)[0];
      const value = leading + translated + trailing;
      if(node.nodeValue !== value) node.nodeValue = value;
    }else if(node.nodeValue !== original){
      node.nodeValue = original;
    }
    renderedText.set(node, node.nodeValue);
  }

  function translateAttribute(element, attribute){
    if(!element.hasAttribute(attribute)) return;
    const key = element.getAttribute(`data-i18n-${attribute}`);
    if(key){
      const value = translateKey(key);
      if(element.getAttribute(attribute) !== value) element.setAttribute(attribute, value);
      return;
    }
    let states = attributeState.get(element);
    if(!states){
      states = new Map();
      attributeState.set(element, states);
    }
    const current = element.getAttribute(attribute);
    let state = states.get(attribute);
    if(!state || state.rendered !== current){
      state = { source:current, rendered:current };
      states.set(attribute, state);
    }
    const value = translatePhrase(state.source);
    if(value !== current) element.setAttribute(attribute, value);
    state.rendered = value;
  }

  function translateElement(element){
    const key = element.getAttribute('data-i18n');
    if(key){
      const value = translateKey(key);
      if(element.textContent !== value) element.textContent = value;
    }
    ATTRIBUTES.forEach(attribute => translateAttribute(element, attribute));
  }

  function translate(root){
    if(!root) return;
    if(root.nodeType === 3){
      translateTextNode(root);
      return;
    }
    if(root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if(root.nodeType === 1 && root.matches(ATTRIBUTE_SELECTOR)) translateElement(root);
    root.querySelectorAll?.(ATTRIBUTE_SELECTOR).forEach(translateElement);
    const walker = document.createTreeWalker(root, global.NodeFilter.SHOW_TEXT);
    let node;
    while((node = walker.nextNode())) translateTextNode(node);
  }

  function setLanguage(language){
    if(!languages.includes(language)) throw new Error(`Unsupported language: ${language}`);
    currentLanguage = language;
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : language;
    try{
      global.localStorage.setItem(STORAGE_KEY, language);
    }catch(error){
      console.warn('Could not save the language preference.', error);
    }
    const selector = document.getElementById('appLanguageSelect');
    selector?.querySelectorAll('[data-language]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.language === language));
    });
    translate(document);
    document.dispatchEvent(new CustomEvent('app-language-changed', { detail:{ language } }));
  }

  function initialize(){
    document.documentElement.lang = currentLanguage === 'zh' ? 'zh-CN' : currentLanguage;
    installDialogs();
    const selector = document.getElementById('appLanguageSelect');
    if(selector){
      selector.querySelectorAll('[data-language]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.language === currentLanguage));
        button.addEventListener('click', () => setLanguage(button.dataset.language));
      });
    }
    translate(document);
    if(global.MutationObserver && document.body){
      const observer = new MutationObserver(records => {
        records.forEach(record => {
          if(record.type === 'attributes'){
            if(record.target.nodeType === 1) translateAttribute(record.target, record.attributeName);
            return;
          }
          record.addedNodes.forEach(translate);
          if(record.type === 'characterData') translateTextNode(record.target);
        });
      });
      observer.observe(document.body, {
        childList:true,
        subtree:true,
        characterData:true,
        attributes:true,
        attributeFilter:ATTRIBUTES
      });
    }
  }

  global.AppI18n = {
    getLanguage:() => currentLanguage,
    getLocale:() => ({ vi:'vi-VN', en:'en-US', zh:'zh-CN' })[currentLanguage],
    setLanguage,
    t:translateKey,
    tr:(text, options) => translatePhrase(text, options),
    split:splitPhrase,
    _path:() => lastPath,
    normalize:normalizeSource,
    translate
  };

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', initialize, { once:true });
  }else{
    initialize();
  }
})(window);
