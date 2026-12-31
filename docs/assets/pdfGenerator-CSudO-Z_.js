import{r as e}from"./rolldown-runtime-hePW80VL.js";import{t}from"./jspdf.es.min-DF31zqMu.js";import{t as n}from"./html2canvas-ConHGoMh.js";var r=e(n(),1);function i(e,t){return typeof e!=`number`||Number.isNaN(e)?t:Math.max(2,Math.min(35,Math.round(e*10)/10))}function a(e={}){let t=e.format===`letter`?`letter`:`a4`,n=e.orientation===`landscape`?`landscape`:`portrait`,r=t===`letter`?215.9:210,a=t===`letter`?279.4:297,o=n===`landscape`?a:r,s=n===`landscape`?r:a,c=i(e.marginMm,8),l={top:i(e.margins?.top,c),right:i(e.margins?.right,c),bottom:i(e.margins?.bottom,c),left:i(e.margins?.left,c)};return{format:t,orientation:n,pageWidthMm:o,pageHeightMm:s,margins:l,printableWidthMm:Math.max(50,o-l.left-l.right),printableHeightMm:Math.max(50,s-l.top-l.bottom)}}var o=`
  [data-pdf-fixed-header="true"] {
    position: relative !important;
    width: 100% !important;
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }
  [data-pdf-corner-left="true"] {
    position: absolute !important;
    left: 0 !important;
    top: 0 !important;
    z-index: 20 !important;
  }
  [data-pdf-corner-right="true"] {
    position: absolute !important;
    right: 0 !important;
    top: 0 !important;
    z-index: 20 !important;
  }
  [data-pdf-center-insignia="true"] {
    text-align: center !important;
    margin-left: auto !important;
    margin-right: auto !important;
  }
  [data-pdf-fixed-student="true"] {
    width: 100% !important;
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }
  [data-pdf-student-grid] {
    flex: 1 1 0% !important;
    min-width: 0 !important;
    width: 100% !important;
  }
  [data-pdf-student-grid="2"] {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  }
  [data-pdf-student-grid="3"] {
    display: grid !important;
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
  }
  [data-pdf-student-grid="4"] {
    display: grid !important;
    grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  }
  [data-pdf-student-grid="5"] {
    display: grid !important;
    grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
  }
  [data-pdf-student-grid="6"] {
    display: grid !important;
    grid-template-columns: repeat(6, minmax(0, 1fr)) !important;
  }
  [data-pdf-student-grid] > .col-span-2 {
    grid-column: span 2 / span 2 !important;
  }
  [data-pdf-student-grid] > .col-span-3 {
    grid-column: span 3 / span 3 !important;
  }
  [data-pdf-student-grid] > .col-span-4 {
    grid-column: span 4 / span 4 !important;
  }
  [data-pdf-student-grid] > .text-right {
    text-align: right !important;
  }
  [data-pdf-student-grid] > .text-center {
    text-align: center !important;
  }
  [data-pdf-student-grid] > .justify-self-end {
    justify-self: end !important;
  }
  [data-pdf-student-grid] > .whitespace-nowrap {
    white-space: nowrap !important;
  }
  [data-pdf-student-row="true"] {
    display: flex !important;
    flex-direction: row !important;
    align-items: center !important;
    width: 100% !important;
  }
  [data-pdf-fixed-signatures="true"],
  [data-pdf-fixed-qr="true"],
  tr {
    break-inside: avoid !important;
    page-break-inside: avoid !important;
  }
  [data-passes-page="true"],
  [data-pdf-page="true"] {
    break-inside: avoid !important;
    page-break-inside: avoid !important;
    break-after: page !important;
    page-break-after: always !important;
  }
  [data-passes-page="true"]:last-child,
  [data-pdf-page="true"]:last-child {
    break-after: auto !important;
    page-break-after: auto !important;
  }
  [data-doc-root="true"] .truncate,
  [data-passes-grid="true"] .truncate,
  [data-pdf-page="true"] .truncate,
  [data-passes-page="true"] .truncate,
  .documento-oficial-print .truncate {
    overflow: visible !important;
    text-overflow: clip !important;
    white-space: normal !important;
    word-break: break-word !important;
    overflow-wrap: anywhere !important;
  }
  [data-doc-root="true"] .overflow-hidden,
  [data-passes-grid="true"] .overflow-hidden,
  .documento-oficial-print .overflow-hidden {
    overflow: visible !important;
  }
  [data-doc-root="true"] .overflow-x-auto,
  .documento-oficial-print .overflow-x-auto {
    overflow-x: visible !important;
  }
  [data-doc-root="true"] table,
  .documento-oficial-print table {
    border-collapse: collapse !important;
    box-sizing: border-box !important;
  }
  [data-doc-root="true"] th,
  [data-doc-root="true"] td,
  .documento-oficial-print th,
  .documento-oficial-print td {
    overflow: visible !important;
    text-overflow: clip !important;
    vertical-align: middle !important;
    line-height: 1.35 !important;
    box-sizing: border-box !important;
  }
  [data-boletim-visto="true"] {
    display: flex !important;
    flex-direction: column !important;
    align-items: center !important;
    justify-content: center !important;
    text-align: center !important;
  }
  [data-boletim-visto="true"] p,
  [data-boletim-visto="true"] span,
  [data-boletim-visto="true"] div {
    text-align: center !important;
  }
  .boletins-grid-4 {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 8px !important;
    width: 100% !important;
  }
  .boletins-stack-2 {
    display: flex !important;
    flex-direction: column !important;
    gap: 8px !important;
    width: 100% !important;
  }
  [data-passes-grid="true"] .passes-sheet-grid,
  .passes-sheet-grid {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    gap: 8px !important;
    width: 100% !important;
  }
`,s=/(?:oklch|oklab|lab|lch|color-mix|color)\s*\(/i,c=/(?:^|[^a-zA-Z0-9_-])(oklch|oklab|lab|lch|color-mix|color)\s*\(/gi,l=null,u=new Map;function d(){if(l)return l;try{let e=document.createElement(`canvas`);return e.width=1,e.height=1,l=e.getContext(`2d`,{willReadFrequently:!0}),l}catch{return null}}function f(e,t){if(!e||!s.test(e))return e;let n=``,r=0;for(c.lastIndex=0;r<e.length;){c.lastIndex=r;let i=c.exec(e);if(!i){n+=e.slice(r);break}let a=i[0],o=i[1],s=a.toLowerCase().indexOf(o.toLowerCase()),l=i.index+s,u=e.indexOf(`(`,l);if(u===-1){n+=e.slice(r);break}let d=0,f=-1,p=null;for(let t=u;t<e.length;t++){let n=e[t];if(p){if(n===`\\`){t++;continue}n===p&&(p=null);continue}if(n===`"`||n===`'`){p=n;continue}if(n===`(`)d++;else if(n===`)`&&(d--,d===0)){f=t+1;break}}if(f===-1){n+=e.slice(r);break}n+=e.slice(r,l);let m=e.slice(l,f);n+=t(m),r=f}return n}function p(e){if(!e||e===`transparent`||e===`inherit`||e===`initial`||e===`unset`||e===`none`||e.toLowerCase()===`currentcolor`)return e;let t=e.trim(),n=u.get(t);if(n)return n;try{let e=t;if(t.includes(`var(`)||!t.startsWith(`rgb`)){let n=document.createElement(`div`);n.style.position=`fixed`,n.style.left=`-9999px`,n.style.color=`rgb(17, 24, 39)`,n.style.color=t,document.body.appendChild(n),e=window.getComputedStyle(n).color||t,document.body.removeChild(n)}if(s.test(e)||e.includes(`var(`)){let n=d();if(n){n.clearRect(0,0,1,1),n.fillStyle=`#111827`;try{n.fillStyle=e}catch{}n.fillRect(0,0,1,1);let r=n.getImageData(0,0,1,1).data,i=Number((r[3]/255).toFixed(3)),a=`rgba(${r[0]}, ${r[1]}, ${r[2]}, ${i})`;return u.set(t,a),a}}if(s.test(e)){let e=`rgba(17, 24, 39, 1)`;return u.set(t,e),e}return u.set(t,e),e}catch{return s.test(t)?`rgba(17, 24, 39, 1)`:t}}function m(e){return!e||!s.test(e)?e:f(e,e=>{let t=p(e);return s.test(t)?`rgba(17, 24, 39, 1)`:t})}function h(e,t){let{captureWidthPx:n,isLandscape:r,passesMode:i=!1}=t,a=``;if(Array.from(document.styleSheets).forEach(e=>{try{let t=e.cssRules||e.rules;if(t)for(let e=0;e<t.length;e++)a+=m(t[e].cssText)+`
`}catch{}}),e.querySelectorAll(`style, link[rel="stylesheet"]`).forEach(e=>{e.tagName===`STYLE`?e.textContent=m(e.textContent||``):e.remove()}),a.trim().length>0){let t=e.createElement(`style`);t.setAttribute(`data-sge-compiled-styles`,`true`),t.textContent=a,e.head.appendChild(t)}let c=e.createElement(`style`);c.innerHTML=`
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
      box-sizing: border-box !important;
    }
    body {
      background-color: #ffffff !important;
      color: #000000 !important;
      margin: 0 !important;
      padding: 0 !important;
    }
    .no-print, button, input[type="button"], input[type="submit"], nav {
      display: none !important;
    }
    .print\\:block, .print-only {
      display: block !important;
    }
    .print\\:flex {
      display: flex !important;
    }
    .documento-oficial-print {
      background-color: #ffffff !important;
      color: #000000 !important;
      display: block !important;
      visibility: visible !important;
    }
    ${o}
  `,e.head.appendChild(c),e.documentElement.style.width=`${n}px`,e.documentElement.style.minWidth=`${n}px`,e.body.style.width=`${n}px`,e.body.style.minWidth=`${n}px`,e.body.style.margin=`0`,e.body.style.padding=`0`,e.body.style.overflow=`visible`,e.body.style.backgroundColor=`#ffffff`;let l=e.querySelector(`[data-sge-pdf-target="true"]`);if(l){let t=l;for(;t&&t!==e.body&&t!==e.documentElement;)t.classList.remove(`no-print`),t.style.display===`none`&&(t.style.display=`block`),t.style.visibility=`visible`,t.style.overflow=`visible`,t=t.parentElement;(l.style.position===`fixed`||l.style.position===`absolute`||l.style.left&&l.style.left.startsWith(`-`))&&(l.style.position=`static`,l.style.left=`auto`,l.style.top=`auto`),l.style.width=`${n}px`,l.style.minWidth=`${n}px`,l.style.maxWidth=`${n}px`,l.style.zoom=`1`,l.style.transform=`none`,l.style.margin=`0 auto`,l.style.boxSizing=`border-box`,l.style.overflow=`visible`,l.style.backgroundColor=`#ffffff`}e.querySelectorAll(`[style*="zoom"]`).forEach(e=>{e.style.zoom=`1`}),e.querySelectorAll(`[data-passes-grid="true"] .grid, .passes-grid-container, .passes-sheet-grid`).forEach(e=>{let t=e;t.style.display=`grid`,t.style.gridTemplateColumns=r?`repeat(4, minmax(0, 1fr))`:`repeat(2, minmax(0, 1fr))`,t.style.gap=`8px`,t.style.width=`100%`}),e.querySelectorAll(`.boletins-grid-4`).forEach(e=>{let t=e;t.style.display=`grid`,t.style.gridTemplateColumns=`repeat(2, minmax(0, 1fr))`,t.style.gap=`8px`,t.style.width=`100%`}),e.querySelectorAll(`.overflow-x-auto, [class*="overflow-x"], .overflow-y-auto, .overflow-hidden, .max-h-\\[75vh\\]`).forEach(e=>{let t=e;i&&t.tagName===`IMG`||(t.style.overflow=`visible`,t.style.maxHeight=`none`,t.closest(`[data-passes-grid="true"]`)||(t.style.width=t.classList.contains(`overflow-x-auto`)?`100%`:t.style.width,t.style.maxWidth=t.classList.contains(`overflow-x-auto`)?`none`:t.style.maxWidth))}),e.querySelectorAll(`[data-official-signature="true"]`).forEach(e=>{let t=e;t.style.overflow=`visible`,t.parentElement&&(t.parentElement.style.overflow=`visible`)}),e.querySelectorAll(`[data-official-signature-img="true"]`).forEach(e=>{let t=e;t.style.maxWidth=`none`,t.style.imageRendering=`auto`}),e.querySelectorAll(`.truncate`).forEach(e=>{let t=e;t.style.overflow=`visible`,t.style.textOverflow=`clip`,t.style.whiteSpace=`normal`,t.style.wordBreak=`break-word`});let u=n,d=[];if(l){if(!i){let t=l.scrollWidth||0;t>n+4&&(u=Math.min(t+16,2400),e.documentElement.style.width=`${u}px`,e.documentElement.style.minWidth=`${u}px`,e.body.style.width=`${u}px`,e.body.style.minWidth=`${u}px`,l.style.width=`${u}px`,l.style.minWidth=`${u}px`,l.style.maxWidth=`${u}px`)}let t=l.getBoundingClientRect();t.width>0&&(u=t.width),l.querySelectorAll(`tr, thead, [data-pdf-fixed-signatures="true"], [data-pdf-fixed-student="true"], [data-pdf-fixed-qr="true"], article`).forEach(e=>{let n=e.getBoundingClientRect(),r=n.top-t.top,i=n.bottom-t.top;i>r&&i-r<540&&d.push({top:r,bottom:i})})}e.querySelectorAll(`svg`).forEach(e=>{let t=e.getBoundingClientRect();!e.getAttribute(`width`)&&t.width>0&&e.setAttribute(`width`,String(Math.round(t.width))),!e.getAttribute(`height`)&&t.height>0&&e.setAttribute(`height`,String(Math.round(t.height)))});let f=e.defaultView||window,h=[[`color`,`color`],[`backgroundColor`,`background-color`],[`borderTopColor`,`border-top-color`],[`borderRightColor`,`border-right-color`],[`borderBottomColor`,`border-bottom-color`],[`borderLeftColor`,`border-left-color`],[`outlineColor`,`outline-color`],[`textDecorationColor`,`text-decoration-color`],[`webkitTextStrokeColor`,`-webkit-text-stroke-color`],[`caretColor`,`caret-color`],[`accentColor`,`accent-color`],[`columnRuleColor`,`column-rule-color`],[`fill`,`fill`],[`stroke`,`stroke`],[`stopColor`,`stop-color`],[`floodColor`,`flood-color`],[`lightingColor`,`lighting-color`]],g=[[`backgroundImage`,`background-image`,`none`],[`boxShadow`,`box-shadow`,`none`],[`textShadow`,`text-shadow`,`none`],[`borderColor`,`border-color`,`rgba(17, 24, 39, 1)`],[`listStyleImage`,`list-style-image`,`none`],[`filter`,`filter`,`none`],[`backdropFilter`,`backdrop-filter`,`none`]],_=[`fill`,`stroke`,`stop-color`,`color`,`style`];return e.querySelectorAll(`*`).forEach(e=>{let t=e;for(let e of _){let n=t.getAttribute?.(e);n&&s.test(n)&&t.setAttribute(e,m(n))}if(t.style)try{let e=f.getComputedStyle(t);if(!e)return;for(let[n,r]of h){let i=e[n]||e.getPropertyValue(r);if(i&&s.test(i)){let e=p(i);t.style.setProperty(r,s.test(e)?`rgba(17, 24, 39, 1)`:e,`important`)}}for(let[n,r,i]of g){let a=e[n]||e.getPropertyValue(r);if(a&&s.test(a)){let e=m(a);t.style.setProperty(r,s.test(e)?i:e,`important`)}}}catch{}}),{domWidth:u,unbreakableIntervals:d}}async function g(e){try{document.fonts&&document.fonts.ready&&await Promise.race([document.fonts.ready,new Promise(e=>setTimeout(e,1200))])}catch{}let t=Array.from(e.querySelectorAll(`img`)).map(e=>e.complete&&e.naturalHeight!==0?Promise.resolve():new Promise(t=>{e.onload=()=>t(),e.onerror=()=>t(),setTimeout(t,2500)}));await Promise.all(t)}function _(e,t,n,r,i=[]){let a=Math.max(120,Math.floor(r*.88)),o=null;for(let e of i){let n=e.bottom-e.top;n<=0||n>a||e.top<t&&e.bottom>t&&(o===null||e.top<o)&&(o=e.top)}if(o!==null){let e=Math.floor(o)-2;if(e-n>=100)return e}let s=e.getContext(`2d`,{willReadFrequently:!0});if(!s)return t;let c=e.width,l=Math.min(e.height-2,t+18),u=Math.max(n+60,t-140),d=Math.max(2,Math.floor(c/200)),f=t,p=-1;for(let e=l;e>=u;e--)try{let t=s.getImageData(0,e,c,1).data,n=0,r=0;for(let e=0;e<c;e+=d){let i=e*4,a=t[i],o=t[i+1],s=t[i+2];a>=240&&o>=240&&s>=240&&n++,r++}let i=r>0?n/r:0;if(i>=.96)return e;i>p&&(p=i,f=e)}catch{return t}return p>=.85?f:t}async function v(e,n,i={}){let o=null;if(o=typeof e==`string`?document.getElementById(e):e,!o)return console.error(`downloadElementAsPdf: Elemento não encontrado no DOM`,e),!1;let s=n.replace(/\.pdf$/i,``).trim()||`Documento_Oficial_MED`,c=i.scale||2.3,{format:l,orientation:u,margins:d,printableWidthMm:f,printableHeightMm:p}=a(i);await g(o);let m=o.style.backgroundColor,v=o.hasAttribute(`data-sge-pdf-target`),b=o.getBoundingClientRect().width,x=o.scrollWidth,S=o.id===`recibo-imprimir-modal`||b>0&&b<=430&&!o.querySelector(`table`);o.style.backgroundColor=`#ffffff`,o.setAttribute(`data-sge-pdf-target`,`true`);try{let e=u===`landscape`,n=l===`letter`?e?1056:816:e?1122:794,i=S?Math.max(320,Math.round(b||360)):Math.max(n,Math.round(x||n)),a=new t({orientation:u,unit:`mm`,format:l,compress:!0}),m=Array.from(o.querySelectorAll(`[data-passes-page="true"]`)),g=m.length>0?m:Array.from(o.querySelectorAll(`[data-pdf-page="true"]`)),v=m.length>0;if(g.length>0){for(let t=0;t<g.length;t++){let i=g[t];t>0&&a.addPage(l,u);let o=i.hasAttribute(`data-sge-pdf-target`);i.setAttribute(`data-sge-pdf-target`,`true`);let s=v?n:Math.max(n,Math.round(i.scrollWidth||n));try{let t=await(0,r.default)(i,{scale:c,useCORS:!0,allowTaint:!1,backgroundColor:`#ffffff`,logging:!1,imageTimeout:15e3,windowWidth:Math.max(s+80,e?1280:1024),onclone:t=>{try{h(t,{captureWidthPx:s,isLandscape:e,passesMode:v})}catch(e){console.warn(`[PDF Generator] Aviso no ajuste do clone:`,e)}}}),n=f/t.width,o=t.height*n,l=o>p?p/o:1,u=f*l,m=o*l,g=d.left+Math.max(0,(f-u)/2);a.addImage(t.toDataURL(`image/png`),`PNG`,g,d.top,u,m,void 0,`FAST`)}finally{o||i.removeAttribute(`data-sge-pdf-target`)}}return a.save(`${s}.pdf`),!0}let y={domWidth:i,unbreakableIntervals:[]},C=await(0,r.default)(o,{scale:c,useCORS:!0,allowTaint:!1,backgroundColor:`#ffffff`,logging:!1,imageTimeout:15e3,windowWidth:Math.max(i+80,e?1280:1024),onclone:t=>{try{y=h(t,{captureWidthPx:i,isLandscape:e,passesMode:!1})}catch(e){console.warn(`[PDF Generator] Aviso no ajuste do clone:`,e)}}}),w=C.height,T=C.width,E=T/Math.max(1,y.domWidth),D=y.unbreakableIntervals.map(e=>({top:e.top*E,bottom:e.bottom*E}));if(S){let e=Math.min(f,105),t=w*e/T,n=d.left+Math.max(0,(f-e)/2),r=d.top+2,i=C.toDataURL(`image/png`);return a.addImage(i,`PNG`,n,r,e,Math.min(t,Math.max(20,p-4)),void 0,`FAST`),a.save(`${s}.pdf`),!0}let O=f,k=w*O/T;if(k<=p+2){let e=C.toDataURL(`image/png`);a.addImage(e,`PNG`,d.left,d.top,O,Math.min(k,p),void 0,`FAST`)}else{let e=Math.floor(T*p/O),t=0,n=0;for(;t<w-2;){n>0&&a.addPage(l,u);let r=w-t,i;if(r<=e)i=r;else{let n=_(C,t+e,t,e,D);i=Math.max(120,Math.min(r,n-t))}let o=document.createElement(`canvas`);o.width=T,o.height=i;let s=o.getContext(`2d`);if(s){s.fillStyle=`#ffffff`,s.fillRect(0,0,o.width,o.height),s.drawImage(C,0,t,T,i,0,0,T,i);let e=o.toDataURL(`image/png`),n=i*O/T;a.addImage(e,`PNG`,d.left,d.top,O,n,void 0,`FAST`)}t+=i,n++}}return a.save(`${s}.pdf`),!0}catch(e){return console.error(`[PDF Generator] Falha na renderização de canvas:`,e),y(o,s,i),!0}finally{o.style.backgroundColor=m,v||o.removeAttribute(`data-sge-pdf-target`)}}function y(e,t,n={}){try{let{format:r,orientation:i,margins:s}=a(n),c=document.createElement(`iframe`);c.style.position=`fixed`,c.style.right=`0`,c.style.bottom=`0`,c.style.width=`0`,c.style.height=`0`,c.style.border=`0`,document.body.appendChild(c);let l=c.contentWindow?.document;if(!l){window.print();return}let u=``;Array.from(document.styleSheets).forEach(e=>{try{let t=e.cssRules||e.rules;if(t)for(let e=0;e<t.length;e++)u+=t[e].cssText+`
`}catch{}}),l.open(),l.write(`
      <!DOCTYPE html>
      <html lang="pt-AO">
        <head>
          <meta charset="utf-8">
          <title>${t}</title>
          <style>${u}</style>
          <style>
            @page {
              size: ${r} ${i};
              margin: ${s.top}mm ${s.right}mm ${s.bottom}mm ${s.left}mm;
            }
            body { 
              background: #ffffff !important; 
              color: #000000 !important; 
              padding: 0 !important; 
              margin: 0 !important; 
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important; 
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            .no-print, button { display: none !important; }
            .print\\:block { display: block !important; }
            .print\\:flex { display: flex !important; }
            svg { display: inline-block !important; }
            #despacho-direcao-a4-pdf, #ata-direcao-a4-pdf {
              position: static !important;
              left: auto !important;
              top: auto !important;
              width: 100% !important;
            }
            .truncate {
              overflow: visible !important;
              text-overflow: clip !important;
              white-space: normal !important;
              word-break: break-word !important;
            }
            ${o}
          </style>
        </head>
        <body>
          <div style="background: #ffffff; width: 100%; overflow: visible;">
            ${e.outerHTML}
          </div>
        </body>
      </html>
    `),l.close(),setTimeout(()=>{try{c.contentWindow?.focus(),c.contentWindow?.print()}catch{window.print()}finally{setTimeout(()=>{c.parentNode&&document.body.removeChild(c)},2e3)}},450)}catch(e){console.error(`[PDF Generator] Erro na impressão direta:`,e),window.print()}}export{y as n,a as r,v as t};