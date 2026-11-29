import {api,AI_API_URL,session,setSession} from './api.js';
const page=document.body.dataset.page;
const view=document.querySelector('#view');
const params=new URLSearchParams(location.search);
const stations=['Расшифруй!','Представь наоборот!','Найди двойника!','Включи в разговор!','Не попадись!'];
const sections=['Понимаю','Выбираю','Применяю'];
const stageName={before:'Стартовая',after:'Повторная','':'Упражнение'};
const maxima=[5,5,10];

function el(tag,attributes={},...children) {
  const element=document.createElement(tag);
  for(const [key,value] of Object.entries(attributes)) {
    if(value!==undefined&&value!==null) element.setAttribute(key,String(value));
  }
  element.append(...children.flat(Infinity).filter(x=>x!==undefined&&x!==null&&x!==false));
  return element;
}
const title=(text,description)=>el('header',{class:'section-head'},el('div',{},el('h1',{},text), description&&el('p',{},description)));
const paragraph=text=>el('p',{},text);
const panel=(...items)=>el('section',{class:'panel'},...items);
const link=(label,href,style='secondary')=>el('a',{href,class:'button '+style},label);
const actions=(...items)=>el('div',{class:'actions'},...items);
const notice=text=>el('p',{class:'notice'},text);
const status=()=>el('div',{class:'status',role:'status','aria-live':'polite'});
function announce(region,message,error=false) { region.textContent=message;region.dataset.error=error; }
function button(label,run,style='') {
  const node=el('button',{type:'button',class:style},label);
  node.addEventListener('click',run);
  return node;
}
function form(fields,label,submit) {
  const message=status();
  const control=el('button',{type:'submit'},label);
  const node=el('form',{class:'form'},...fields,actions(control),message);
  node.addEventListener('submit',async event=>{
    event.preventDefault();
    control.disabled=true;
    announce(message,'Загрузка…');
    try { await submit(Object.fromEntries(new FormData(node)),message,node); }
    catch(error){ announce(message,error.message,true); }
    finally { control.disabled=false; }
  });
  return node;
}
const field=(label,name,value='',attributes={})=>el('label',{},label,el('input',{name,value,...attributes}));
const textarea=(label,name,value='',attributes={})=>el('label',{},label,el('textarea',{name,...attributes},value));
function select(label,name,items,value='') {
  const control=el('select',{name},items.map(item=>el('option',{value:item[0]},item[1])));
  control.value=value;
  return el('label',{},label,control);
}
function media(value) {
  if(typeof value!=='string') return '';
  if(/^assets\/[a-z0-9.-]+$/i.test(value)) return './'+value;
  try { const url=new URL(value);return url.protocol==='https:'?url.href:''; } catch { return ''; }
}
function phraseVisual(row) {
  const symbols={'Эмоции и настроение':'◉','Дружба и общение':'“ ”','Учёба и труд':'✧','Время и расстояние':'◷','Оценка и ошибки':'◎'};
  return el('div',{class:'phrase-visual','data-topic':row.category,'aria-hidden':'true'},
    el('span',{class:'topic-label'},row.category),el('span',{class:'topic-symbol'},symbols[row.category]||'✧'));
}
function cover(value,alt,className='card-image') {
  const source=media(value)||'./assets/cover.webp';
  const image=el('img',{src:source,alt,class:className,loading:'lazy'});
  image.addEventListener('error',()=>{image.src='./assets/cover.webp';},{once:true});
  return image;
}
async function file(name) {
  const response=await fetch('./assets/'+name);
  if(!response.ok) throw new Error('Не удалось загрузить учебные материалы.');
  return response.json();
}
function login(role) {
  if(!AI_API_URL) return panel(notice('Сервер проекта ещё не подключён. Кабинет откроется после публикации Worker.'),link('Попробовать пример','./stations.html?station=1&phrase=p17'));
  return panel(el('h2',{},role==='teacher'?'Войти как учитель':'Войти как ученик'),
    form([field('Логин','login','',{required:true,autocomplete:'username',maxlength:48}),field('Пароль','password','',{required:true,type:'password',autocomplete:'current-password',maxlength:160})],'Войти',
    async(data,message)=>{
      const result=await api('/login','POST',data);
      if(result.role!==role) {
        setSession(result);
        try{await api('/logout','POST');}finally{setSession(null);}
        throw new Error('Для этой учётной записи откройте другой кабинет.');
      }
      setSession(result);
      location.reload();
    }));
}
function account(role) {
  const user=session();
  if(!user||user.expires*1000<Date.now()) return login(role);
  if(user.role!==role) return panel(paragraph('Открыта другая учётная запись.'),accountBar(user));
  return null;
}
function accountBar(user=session()) {
  const message=status();
  return el('div',{class:'panel'},el('b',{},user.code),actions(button('Выйти',async event=>{
    event.currentTarget.disabled=true;
    try { await api('/logout','POST');setSession(null);location.reload(); }
    catch(error){ announce(message,error.message,true); }
  },'secondary')),message);
}
function appendHeader(text,description) { view.replaceChildren(title(text,description)); }
function appendError(error) {
  if(!session()&&AI_API_URL&&['progress','teacher','diagnosis','assistant'].includes(page)) {
    view.append(login(page==='teacher'?'teacher':'student'));
  }
  const message=status();
  announce(message,error.message,true);
  view.append(panel(message,button('Повторить загрузку',()=>location.reload(),'secondary')));
}
async function catalog() {
  const id=params.get('id');
  const offline=AI_API_URL?null:await file('catalog.json');
  if(id) {
    const row=offline?offline.find(item=>item.id===id):await api('/phrase?id='+encodeURIComponent(id));
    if(!row) throw new Error('Выражение не найдено.');
    appendHeader(row.title,row.category);
    view.append(panel(cover(row.id==='p17'&&row.image==='assets/cover.webp'?'assets/elephant.webp':row.image,row.id==='p17'&&row.image==='assets/cover.webp'?'Маленькая муха и большой слон':'Иллюстрация карточки','detail-image'),
      el('h2',{},'Значение'),paragraph(row.meaning),el('h3',{},'Пример'),paragraph(row.example||'Пример ещё не добавлен.'),
      row.kk&&el('p',{},'Близкий казахский вариант ',el('strong',{lang:'kk'},row.kk)),
      paragraph(row.comparison||''),paragraph(row.body||''),row.mistake&&notice(row.mistake),el('p',{class:'muted'},row.source||'Источник пока не указан.'),
      actions(link('Упражнения','./stations.html?phrase='+encodeURIComponent(row.id)),link('В библиотеку','./catalog.html'),
      media(row.document)&&link('Документ',media(row.document)),media(row.video)&&link('Видео по ссылке',media(row.video)))));
    return;
  }
  appendHeader('Библиотека','Значения, примеры и казахские соответствия.');
  const list=el('div',{class:'grid'});
  const pagination=el('div',{class:'actions'});
  const message=status();
  const query=field('Поиск по словам','q','',{maxlength:120,type:'search'});
  const category=select('Тема','category',[['','Все темы']]);
  const cat=category.querySelector('select');
  const search=query.querySelector('input');
  let current=0,generation=0;
  async function load() {
    const version=++generation;
    announce(message,'Загрузка…');
    try {
      let result;
      if(offline) {
        const words=search.value.trim().toLowerCase();
        const hits=offline.filter(row=>(!cat.value||row.category===cat.value)&&[row.title,row.meaning,row.kk].join(' ').toLowerCase().includes(words));
        result={items:hits.slice(current*8,current*8+8),total:hits.length,categories:[...new Set(offline.map(row=>row.category))]};
      } else result=await api('/catalog?'+new URLSearchParams({q:search.value,category:cat.value,page:current}));
      if(version!==generation)return;
      const value=cat.value;
      cat.replaceChildren(el('option',{value:''},'Все темы'),...result.categories.map(name=>el('option',{value:name},name)));
      cat.value=value;
      list.replaceChildren(...result.items.map(row=>panel(row.image==='assets/cover.webp'?phraseVisual(row):cover(row.image,'Обложка учебной карточки'),el('span',{class:'pill'},row.category),el('h2',{},row.title),paragraph(row.meaning),link('Открыть карточку','./catalog.html?id='+encodeURIComponent(row.id)))));
      announce(message,result.total?'Найдено: '+result.total:'Выражений по этим условиям нет. Попробуйте другие слова или тему.');
      pagination.replaceChildren(current>0?button('Назад',()=>{current--;load();},'secondary'):'',current*8+8<result.total?button('Дальше',()=>{current++;load();},'secondary'):'');
    } catch(error) { if(version===generation)announce(message,error.message,true); }
  }
  const controls=el('form',{class:'filter'},query,category,el('button',{type:'submit'},'Найти'));
  controls.addEventListener('submit',event=>{event.preventDefault();current=0;load();});
  cat.addEventListener('change',()=>{current=0;load();});
  view.append(controls,message,list,pagination);
  await load();
}
function taskForm(task,handler,label='Проверить ответ') {
  const fields=task.options.length
    ? el('fieldset',{},el('legend',{},task.question),task.options.map(option=>el('label',{class:'choice'},el('input',{name:'response',type:'radio',value:option,required:true}),option)))
    : textarea(task.question,'response','',{required:true,maxlength:900});
  return form([fields],label,handler);
}
async function practice() {
  const station=Math.min(5,Math.max(1,Number(params.get('station'))||1));
  const phrase=params.get('phrase')||'';
  const target=params.get('task');
  const online=Boolean(AI_API_URL&&session()?.role==='student');
  appendHeader('Пять станций','Выбери, какое умение хочешь потренировать.');
  view.append(actions(...stations.map((name,i)=>link(name,'./stations.html?'+new URLSearchParams({station:i+1,...(phrase?{phrase}:{})}),i+1===station?'':'secondary'))));
  if(!online) view.append(notice('Открытая практика: 250 заданий. Для сохранения ответов войдите как ученик.'),link('Войти','./progress.html'));
  const tasks=online
    ? await api('/practice?'+new URLSearchParams({station,phrase}))
    : (await file('demo.json')).filter(t=>t.station===station&&(!phrase||t.phrase_id===phrase));
  if(!tasks.length) { view.append(notice('Для выбранного фильтра заданий пока нет.'),link('Показать станцию','./stations.html?station='+station));return; }
  const area=el('div',{class:'stack'});
  view.append(area);
  let index=Math.max(0,tasks.findIndex(task=>task.id===target));
  function show() {
    const task=tasks[index];
    const card=panel(el('span',{class:'pill'},(index+1)+' из '+tasks.length),el('h2',{},stations[station-1]),
      station===2&&task.phrase_id==='p17'&&cover('assets/elephant.webp','Маленькая муха и большой слон','detail-image'));
    card.append(taskForm(task,async(data,message,node)=>{
      if(online) {
        const result=await api('/answer','POST',{task:task.id,response:data.response});
        announce(message,(result.score===null?'':result.score+' / '+result.maximum+' · ')+result.feedback+(result.score===0?' Правильный вариант: '+result.answer:''));
        if(!task.options.length&&result.answer) card.append(notice('Пример для сравнения: '+result.answer));
      } else announce(message,task.options.length?(data.response===task.answer_key?'Верно. ':'Попробуй ещё. ')+task.explanation:'Пример для сравнения: '+task.explanation);
      if(online) {
        node.querySelectorAll('input,textarea').forEach(input=>input.disabled=true);
        node.querySelector('button').hidden=true;
      }
      if(online&&!task.options.length) card.append(link('Обсудить с помощником','./assistant.html?phrase='+encodeURIComponent(task.phrase_id)));
    }));
    card.append(actions(button('Предыдущее',()=>{index--;show();},'secondary'),button('Следующее',()=>{index++;show();},'secondary')));
    card.lastElementChild.firstElementChild.disabled=index===0;
    card.lastElementChild.lastElementChild.disabled=index===tasks.length-1;
    area.replaceChildren(card);
  }
  show();
}
async function diagnosis() {
  appendHeader('Знаю или умею?','Понимаю — 5 баллов. Выбираю — 5 баллов. Применяю — 10 баллов.');
  const gate=account('student');
  if(gate){view.append(gate);return;}
  const stage=params.get('stage');
  if(!['before','after'].includes(stage)) {
    const progress=await api('/progress');
    const cards=['before','after'].map(key=>{
      const state=progress.diagnosis.find(item=>item.stage===key);
      return panel(el('h2',{},stageName[key]),paragraph(state?.completed?'Ответы отправлены.':state?'Есть сохранённые ответы.':'15 заданий.'),
        state?.completed?link('Результаты','./progress.html'):link(state?'Продолжить':'Начать','./diagnosis.html?stage='+key,''));
    });
    view.append(el('div',{class:'feature-grid'},cards));
    return;
  }
  const area=el('div',{class:'stack'});
  view.append(area);
  async function show() {
    const result=await api('/diagnosis','POST',{stage});
    if(!result.task) {area.replaceChildren(panel(el('h2',{},'Ответы отправлены'),paragraph('Свободные ответы оценивает учитель.'),link('Мой маршрут','./progress.html','')));return;}
    const task=result.task;
    area.replaceChildren(panel(el('span',{class:'pill'},stageName[stage]+' · '+(result.count+1)+' из '+result.total),
      el('h2',{},sections[task.station-1]),taskForm(task,async(data,message,node)=>{
        await api('/answer','POST',{stage,task:task.id,response:data.response});
        announce(message,'Ответ сохранён.');
        node.querySelectorAll('input,textarea').forEach(input=>input.disabled=true);
        node.querySelector('button').hidden=true;
        try { await show(); } catch(error) { announce(message,'Ответ сохранён. '+error.message,true);node.append(link('Продолжить','./diagnosis.html?stage='+stage)); }
      },'Сохранить и продолжить'),link('Выйти из задания','./diagnosis.html')));
  }
  await show();
}
async function progress() {
  appendHeader('Мой маршрут','Диагностика, история ответов и повторение.');
  const gate=account('student');
  if(gate){view.append(gate);return;}
  const state=await api('/progress');
  const lastPractice=state.rows.find(row=>!row.stage);
  view.append(accountBar(),panel(el('h2',{},'Изучено '+state.studied+' из '+state.total+' выражений'),el('progress',{value:state.studied,max:state.total||1,'aria-label':'Изучено выражений'}),paragraph(lastPractice?'Последняя станция: '+stations[lastPractice.station-1]:'Выбери первую станцию.'),actions(link('Диагностика','./diagnosis.html',''),link('Упражнения','./stations.html'),link('ФразеоПомощник','./assistant.html'))));
  const comparison=panel(el('h2',{},'До и после'));
  for(const stage of ['before','after']) {
    const entry=state.diagnosis.find(row=>row.stage===stage);
    const rows=state.rows.filter(row=>row.stage===stage);
    const pending=rows.filter(row=>row.score===null).length;
    const sum=rows.reduce((total,row)=>total+(row.score||0),0);
    const bars=el('div',{class:'bars'},sections.map((label,i)=>{
      const score=rows.filter(row=>row.station===i+1).reduce((total,row)=>total+(row.score||0),0);
      return el('div',{},el('strong',{},label+' · '+score+' / '+maxima[i]),el('progress',{value:score,max:maxima[i],'aria-label':stageName[stage]+': '+label}));
    }));
    comparison.append(el('h3',{},stageName[stage]),entry?el('div',{},paragraph(entry.completed?'Отправлено '+entry.completed+' (UTC)':'В процессе'),bars,paragraph(entry.completed&&!pending?'Итог: '+sum+' / 20 · '+(sum*5)+' %':pending?'Ожидают проверки: '+pending:'Ответы ещё не завершены.')):paragraph('Диагностика ещё не начата.'));
  }
  const history=panel(el('h2',{},'История и ошибки'));
  if(!state.rows.length) history.append(paragraph('Ответов пока нет.'));
  const missed=state.rows.filter(r=>r.score!==null&&r.score<r.maximum);
  missed.slice(0,8).forEach(row=>history.append(el('p',{},row.question,' ',link('Повторить','./stations.html?phrase='+encodeURIComponent(row.phrase_id)+'&station='+(!row.stage?row.station:1)+(!row.stage?'&task='+encodeURIComponent(row.task_id):'')))));
  state.rows.slice(0,35).forEach(row=>history.append(el('details',{},el('summary',{},stageName[row.stage]+' · '+row.question),paragraph(row.response),paragraph(row.score===null?'Ожидает оценки':row.score+' / '+row.maximum),paragraph(row.feedback),paragraph(row.created+' UTC · попытка '+row.number))));
  view.append(comparison,history);
}
async function assistant() {
  appendHeader('ФразеоПомощник','Спроси о значении или проверь, уместен ли фразеологизм в твоей ситуации.');
  if(!AI_API_URL){view.append(panel(notice('Генеративный помощник пока не подключён.')));return;}
  const health=await api('/health');
  if(!health.ai){view.append(panel(notice('Генеративный помощник пока не подключён.')));return;}
  if(!session()){view.append(login('student'));return;}
  const thread=el('div',{class:'stack','aria-live':'polite'});
  let previous='';
  const assistantForm=form([textarea('Твой вопрос','message','',{required:true,maxlength:650})],'Отправить',async(data,message,node)=>{
    const result=await api('/ai','POST',{...data,previous,phrase:params.get('phrase')||''});
    thread.append(notice('Ты: '+data.message),panel(el('strong',{},'ФразеоПомощник'),el('p',{class:'status'},result.answer)));
    previous=data.message;
    node.reset();announce(message,'Ответ получен.');
  });
  view.append(panel(paragraph('Ответ ИИ может содержать ошибки. Пиши без имён, контактов и личных данных.'),thread,assistantForm),
    panel(el('details',{},el('summary',{},'Сообщить о неточности'),form([textarea('Что нужно уточнить?','details','',{required:true,maxlength:500})],'Отправить учителю',async(data,message,node)=>{await api('/report','POST',data);node.reset();announce(message,'Сообщение отправлено.');}))));
}
const phraseEditor=[
  ['title','Выражение'],['meaning','Значение'],['category','Тема'],['kk','Близкий казахский вариант'],
  ['example','Пример'],['body','Основной текст и уместность'],['situation','Речевая ситуация'],['comparison','Сравнение образов'],
  ['mistake','Типичная ошибка'],['source','Словарный источник'],['image','Ссылка на обложку'],['document','Ссылка на документ'],['video','Внешняя ссылка на видео']
];
const stateLabel={draft:'Черновик',published:'Опубликовано',archived:'Архив'};
async function editor(kind,area) {
  const endpoint='/teacher/'+kind;
  const rows=await api(endpoint);
  const isPhrase=kind==='phrases';
  const phrases=isPhrase?[]:await api('/teacher/phrases');
  const choices=select('Запись','id',[['','Новая запись'],...rows.map(row=>[row.id,row.title+(row.stage?' · '+stageName[row.stage]:'')+' · '+row.id+' · '+stateLabel[row.status]])]);
  const control=choices.querySelector('select');
  const edit=el('div',{class:'stack'});
  area.replaceChildren(panel(el('h2',{},isPhrase?'Банк фразеологизмов':'Конструктор заданий'),choices,edit));
  function show(row={}) {
    const required={required:true};
    const fields=isPhrase
      ?phraseEditor.map(([name,label])=>['body','situation','comparison','mistake'].includes(name)
        ?textarea(label,name,row[name]||'',{maxlength:name==='body'?6000:1000})
        :field(label,name,row[name]||'',{required:['title','meaning','category'].includes(name)?true:null,maxlength:1000}))
      :[
        select('Выражение','phrase_id',phrases.map(item=>[item.id,item.title]),row.phrase_id||phrases[0]?.id),
        select('Станция','station',stations.map((name,i)=>[String(i+1),name]),String(row.station||1)),
        field('Заголовок','title',row.title||'',required),textarea('Условие','question',row.question||'',required),
        textarea('Варианты, каждый с новой строки. Для свободного ответа оставьте пустым.','options',row.options?.join('\n')||''),
        field('Точный ключ или образец ответа','answer_key',row.answer_key||'',required),
        textarea('Объяснение','explanation',row.explanation||'',required),
        select('Максимум','points',[['1','1 — выбор ответа'],['2','2 — свободный ответ']],String(row.points||1)),
        field('Сложность','level',row.level||'Базовый',required)
      ];
    const statusControl=select('Статус','status',Object.entries(stateLabel),row.status||'draft');
    const current=el('span',{class:'pill'},row.version?'Версия '+row.version:'Новая запись');
    edit.replaceChildren(current,form([...fields,statusControl],'Сохранить',async(data,message)=>{
      const payload={...data,id:row.id,version:row.version||0};
      if(!isPhrase) Object.assign(payload,{points:Number(data.points),station:Number(data.station),options:data.options.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)});
      const result=await api(endpoint,'PUT',payload);
      Object.assign(row,payload,result);
      current.textContent='Версия '+result.version;
      let option=Array.from(control.options).find(item=>item.value===result.id);
      if(!option){option=el('option',{value:result.id});control.append(option);rows.push(row);}
      option.textContent=row.title+' · '+row.id+' · '+stateLabel[row.status];
      control.value=result.id;
      announce(message,'Изменения сохранены.');
    }));
  }
  control.addEventListener('change',()=>show(rows.find(row=>row.id===control.value)));
  show();
}
function table(head,rows) {
  return el('div',{class:'table-wrap'},el('table',{},el('thead',{},el('tr',{},head.map(label=>el('th',{scope:'col'},label)))),
    el('tbody',{},rows.map(row=>el('tr',{},row.map(value=>el('td',{},value??'—')))))));
}
function csv(rows) {
  const format=value=>{
    let text=String(value??'');
    if(/^\s*[=+\-@\t\r]/.test(text))text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  };
  const values=[['Код','Этап','Раздел','Попытка','Задание','Баллы','Максимум','Дата UTC'],
    ...rows.map(row=>[row.code,stageName[row.stage],row.station,row.number,row.task_id,row.score,row.maximum,row.created])];
  const blob=new Blob(['\uFEFF',values.map(row=>row.map(format).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const href=URL.createObjectURL(blob);
  const node=el('a',{href,download:'frazeo-results.csv'});
  document.body.append(node);node.click();node.remove();setTimeout(()=>URL.revokeObjectURL(href),1000);
}
async function results(area) {
  const output=el('div',{class:'stack'});
  const filters=form([field('Код ученика','code','',{maxlength:32}),select('Этап','stage',[['','Все'],['before','Стартовая'],['after','Повторная']]),
    field('Дата UTC','date','',{type:'date'}),select('Раздел','section',[['','Все'],...stations.map((_,i)=>[String(i+1),'Раздел '+(i+1)])]),
    field('Номер попытки','attempt','',{type:'number',min:1,max:1000})],'Применить фильтры',async(data,message)=>{await load(data);announce(message,'Фильтры применены.');});
  area.replaceChildren(panel(el('h2',{},'Результаты'),el('p',{class:'muted'},'В таблице и CSV до 500 последних подходящих ответов. Уточните фильтры для более ранних результатов.'),filters),output);
  async function load(query={}) {
    const {rows,summary,comparisons,mistakes,reports}=await api('/teacher/results?'+new URLSearchParams(query));
    const percentage=summary.started?Math.round(100*summary.completed/summary.started):0;
    output.replaceChildren(panel(el('h2',{},'Сводка'),paragraph('Участников: '+summary.students+' · начато: '+summary.started+' · завершено: '+summary.completed+' ('+percentage+' %)')),
      panel(el('h2',{},'Сравнение до и после'),comparisons.length?table(['Код','Этап','Умение','Отвечено','Баллы','На проверке'],comparisons.map(row=>[row.code,stageName[row.stage],sections[row.station-1],row.answered,row.points??0,row.pending])):paragraph('Диагностик пока нет.')),
      panel(el('h2',{},'Частые ошибки'),mistakes.length?table(['Задание для повторения','Ошибок'],mistakes.map(row=>[row.question,row.mistakes])):paragraph('Проверенные ошибки пока отсутствуют.')),
      panel(el('h2',{},'Сообщения о неточностях'),reports.length?table(['Сообщение','Дата UTC'],reports.map(row=>[row.details,row.created])):paragraph('Сообщений пока нет.')));
    const detail=panel(el('h2',{},'Ответы участников'),rows.length?button('Выгрузить CSV',()=>csv(rows),'secondary'):paragraph('Ответов по выбранным условиям нет.'));
    for(const row of rows) {
      const item=el('details',{},el('summary',{},row.code+' · '+stageName[row.stage]+' · '+(row.score===null?'На проверке':row.score+' / '+row.maximum)),
        paragraph(row.question),paragraph(row.response),paragraph(row.feedback));
      if(row.maximum===2) item.append(form([
        paragraph('2 — верно по смыслу, форме и контексту. 1 — небольшая ошибка. 0 — выражение не подходит.'),
        select('Баллы','score',[['','Выберите'],['0','0'],['1','1'],['2','2']],row.score===null?'':String(row.score)),
        textarea('Обратная связь','feedback',row.score===null?'':row.feedback,{maxlength:500})
      ],'Сохранить оценку',async(data,message)=>{
        if(data.score==='')throw new Error('Выберите балл.');
        await api('/teacher/grade','PUT',{id:row.id,score:Number(data.score),feedback:data.feedback,previousScore:row.score,previousFeedback:row.feedback});
        row.score=Number(data.score);row.feedback=data.feedback;
        item.querySelector('summary').textContent=row.code+' · '+stageName[row.stage]+' · '+row.score+' / '+row.maximum;
        announce(message,'Оценка сохранена. Для обновления сводки нажмите «Применить фильтры».');
      }));
      detail.append(item);
    }
    output.append(detail);
  }
  await load();
}
async function teacher() {
  appendHeader('Кабинет учителя','Учебные материалы, обезличенные участники и проверка ответов.');
  const gate=account('teacher');
  if(gate){view.append(gate);return;}
  const area=el('div',{class:'stack'});
  const tab=params.get('tab')||'results';
  view.append(accountBar(),actions(...[['results','Результаты'],['phrases','Фразеологизмы'],['tasks','Задания'],['users','Участники']].map(([id,label])=>link(label,'./teacher.html?tab='+id,id===tab?'':'secondary'))),area);
  if(tab==='phrases'||tab==='tasks') await editor(tab,area);
  else if(tab==='users') {
    const state=await api('/teacher/users');
    area.append(panel(el('h2',{},'Участники'),state.length?table(['Код','Логин'],state.map(row=>[row.code,row.login])):paragraph('Учётных записей пока нет.')),
      panel(el('h2',{},'Добавить ученика'),form([
        field('Логин латиницей','login','',{required:true,pattern:'[a-zA-Z0-9-]{3,32}',maxlength:32}),
        field('Код без фамилии','code','',{required:true,maxlength:24})
      ],'Создать и выдать пароль',async(data,message,node)=>{
        const result=await api('/teacher/users','POST',data);
        node.reset();
        announce(message,'Код: '+result.code+'\nЛогин: '+result.login+'\nПароль: '+result.password+'\nСкопируйте пароль и передайте ученику лично.');
      })));
  } else await results(area);
}
const toggle=document.querySelector('.menu-toggle');
toggle.addEventListener('click',()=>{
  const opened=document.querySelector('.sidebar').classList.toggle('open');
  toggle.setAttribute('aria-expanded',String(opened));
});
document.querySelector('#print')?.addEventListener('click',()=>window.print());
const initializers={catalog,stations:practice,diagnosis,progress,assistant,teacher};
if(initializers[page]) {
  initializers[page]().catch(appendError).finally(()=>view.setAttribute('aria-busy','false'));
}
