(function(){
  var T=['purple','blue','cyan','neon','mono'],N={purple:'Roxo',blue:'Azul',cyan:'Ciano',neon:'Neon',mono:'Mono'};
  var C={purple:'#8B5CF6',blue:'#3B82F6',cyan:'#06B6D4',neon:'#A3E635',mono:'#E5E5E7'};
  var BG={dark:{purple:'#0B0914',blue:'#070B16',cyan:'#061015',neon:'#080E0A',mono:'#09090B'},light:{purple:'#F7F5FC',blue:'#F4F7FC',cyan:'#F3FAFC',neon:'#F5F9F2',mono:'#F5F5F6'}};
  var st={t:'purple',m:'dark'};
  try{var s=JSON.parse(localStorage.getItem('cli_tema')||'{}');if(T.indexOf(s.t)>=0)st.t=s.t;if(s.m==='light'||s.m==='dark')st.m=s.m;}catch(e){}
  function apply(){
    var h=document.documentElement;h.setAttribute('data-theme',st.t);h.setAttribute('data-mode',st.m);
    var mt=document.querySelector('meta[name=theme-color]');if(mt)mt.setAttribute('content',BG[st.m][st.t]);
    try{localStorage.setItem('cli_tema',JSON.stringify(st));}catch(e){}
    var d=document;if(!d.querySelectorAll)return;
    [].forEach.call(d.querySelectorAll('[data-theme-btn]'),function(b){b.setAttribute('aria-pressed',b.getAttribute('data-theme-btn')===st.t)});
    [].forEach.call(d.querySelectorAll('[data-mode-label]'),function(e){e.textContent=st.m==='dark'?'Escuro':'Claro'});
  }
  function build(){
    [].forEach.call(document.querySelectorAll('[data-themes]'),function(box){
      if(box.children.length)return;
      T.forEach(function(t){var b=document.createElement('button');b.type='button';b.className='tdot';b.setAttribute('data-theme-btn',t);b.title=N[t];b.setAttribute('aria-label','Tema '+N[t]);b.style.setProperty('--c',C[t]);box.appendChild(b);});
    });
    document.addEventListener('click',function(e){
      var b=e.target.closest&&e.target.closest('[data-theme-btn],[data-mode-toggle]');if(!b)return;
      if(b.hasAttribute('data-mode-toggle'))st.m=st.m==='dark'?'light':'dark';else st.t=b.getAttribute('data-theme-btn');
      apply();
    });
    apply();
  }
  apply();
  window.CLI_TEMA={get:function(){return st},apply:apply};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
})();
