// Lavan Nallainathan | Kitchen and lounge budget
'use strict';
const byId = id => document.getElementById(id);
const money = p => (p/100).toLocaleString('en-GB',{style:'currency',currency:'GBP',minimumFractionDigits:p%100?2:0,maximumFractionDigits:2});
const gbp = p => (p/100).toFixed(2);
const pennies = v => Math.round(Number(v)*100);
const field = v => '"'+String(v).replaceAll('"','""')+'"';
const parseRow = line => {
    let value='',quoted=false; const cells=[];
    for(let i=0;i<line.length;i++){
        if(line[i]==='"'){
            if(quoted&&line[i+1]==='"'){value+='"';i++}
            else quoted=!quoted;
        }else if(line[i]===','&&!quoted){cells.push(value);value=''}
        else value+=line[i];
    }
    cells.push(value);
    if(quoted||cells.length!==9)throw Error('Malformed estimate row');
    return cells;
};
function readPrices(text){
    return text.trim().split(/\r?\n/).slice(1).map((line,i)=>{
        const [group,item,qty,unit,option,basis,defaultCost,note,url]=parseRow(line);
        if(!Number.isInteger(+qty)||+qty<1||!Number.isFinite(+unit)||+unit<0||url&&!url.startsWith('https://'))throw Error('Invalid price or link');
        const cost=pennies(unit);
        return {i,group,item,qty:+qty,cost,original:cost,option,basis,note,url};
    });
}
function calculate(all,wall,top,pct,ret){
    const options=['All',wall,top];
    if(ret&&wall!=='Complex')options.push('Return');
    const rows=all.filter(r=>options.includes(r.option));
    const groups=new Map();
    let sum=0,listed=0;
    for(const r of rows){
        const line=r.qty*r.cost;
        sum+=line;
        if(r.basis==='B&Q'&&r.cost===r.original)listed+=line;
        groups.set(r.group,(groups.get(r.group)||0)+line);
    }
    const contingency=Math.round(sum*pct/100);
    return {groups,rows,listed,sum,contingency,total:sum+contingency,pct};
}
const text=(node,s)=>{node.textContent=s;return node};
function element(tag,cls='',s=''){
    const node=document.createElement(tag);
    node.className=cls;return text(node,s);
}
let all=[],budget;
const wall=byId('wall'),reserve=byId('reserve'),extra=byId('extra'),container=byId('groups');
const topChoice=()=>document.querySelector('input[name="worktop"]:checked').value;
const openSections=()=>Array.from(container.querySelectorAll('details[open]'),d=>d.dataset.key);
const priceChanged=r=>r.cost!==r.original;
function summarise(){
    budget=calculate(all,wall.value,topChoice(),parseInt(reserve.value,10),extra.checked);
    const {total,sum,listed,contingency,pct}=budget;
    text(byId('grand'),money(Math.round(total/100)*100));
    text(byId('total'),money(total));
    text(byId('choice'),wall.selectedOptions[0].textContent+(extra.checked&&wall.value!=='Complex'?' + partition':'')+' · '+topChoice()+' · '+pct+'%');
    text(byId('sum'),money(sum)); text(byId('listed'),money(listed));text(byId('other'),money(sum-listed));
    text(byId('allowLabel'),budget.rows.some(priceChanged)?'Allowances and your edits':'Other parts and work');
    text(byId('cont'),money(contingency));text(byId('contLabel'),'Contingency · '+pct+'%');
    for(const d of container.querySelectorAll('details'))text(d.querySelector('.amount'),money(budget.groups.get(d.dataset.key)));
}
function lineItem(r){
    const row=element('div','line'),main=element('div'),right=element('div','priceedit');
    main.append(element('h3','',r.item),element('small','',r.note));
    const info=element('div','itemmeta'+(r.basis==='Allowance'?' allow':''));
    const meta=element('span');info.append(meta);
    if(r.url){
        const a=element('a','',r.basis==='B&Q'?'View at B&Q ↗':'Reference ↗');
        a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';info.append(' · ',a);
    }
    main.append(info);
    const input=element('input'),subtotal=element('strong');
    input.type='number';input.min=0;input.max=999999;input.step='.01';input.inputMode='decimal';input.value=gbp(r.cost);
    input.setAttribute('aria-label',r.item+' unit price in pounds');
    right.append(element('span','',r.qty+' × £'),input,subtotal);
    function update(){
        text(meta,priceChanged(r)?'Edited · originally '+money(r.original):r.basis);
        text(subtotal,money(r.qty*r.cost));input.classList.toggle('changed',priceChanged(r));
    }
    input.addEventListener('input',()=>{
        if(!input.value||!input.validity.valid)return;
        r.cost=pennies(input.value);update();summarise();
    });
    input.addEventListener('blur',()=>{input.value=gbp(r.cost)});
    update();row.append(main,right);return row;
}
function render(){
    const opened=openSections();
    container.replaceChildren();
    const complex=wall.value==='Complex';
    byId('returnlabel').style.display=complex?'none':'flex';
    extra.disabled=complex;
    text(byId('wallnote'),{
        Steel:'Includes one beam. An engineer needs to check the arch, doorway and any wall between the rooms.',
        Partition:'Assumes the wall carries no structural load. Check whether opening up the kitchen affects the stair escape route.',
        Complex:'Combined allowance for interacting walls, additional steel or a post. Both walls are covered here. Confirm the support scheme first.'
    }[wall.value]);
    text(byId('worknote'),topChoice()==='Quartz'?'Includes templating, cut-outs and fitting.':'Two 3 m marble-effect lengths, plus cutting and fitting.');
    summarise();
    for(const [group,subtotal] of budget.groups){
        const d=element('details'),s=element('summary'),lines=element('div','lines');
        d.dataset.key=group;d.open=opened.includes(group);
        s.append(element('span','',group),element('span','amount',money(subtotal)));
        budget.rows.filter(r=>r.group===group).forEach(r=>lines.append(lineItem(r)));
        d.append(s,lines);d.addEventListener('toggle',expandLabel);container.append(d);
    }
    expandLabel();
}
function expandLabel(){text(byId('expand'),container.querySelector('details:not([open])')?'Open all':'Close all')}
function exportRows(b){
    const lines=[['Category','Item','Quantity','Unit GBP','Cost GBP','Option','Price basis','Notes','Link']];
    for(const r of b.rows)lines.push([r.group,r.item,r.qty,gbp(r.cost),gbp(r.qty*r.cost),r.option,priceChanged(r)?'Edited':r.basis,r.note,r.url]);
    for(const [name,value] of [['Subtotal',b.sum],['Contingency '+b.pct+'%',b.contingency],['Total including contingency',b.total]])lines.push(['Summary',name,'','',gbp(value),'','','','']);
    return '\uFEFF'+lines.map(a=>a.map(field).join(',')).join('\r\n');
}
function init(source){
    all=readPrices(source);
    for(const input of document.querySelectorAll('.controls input, .controls select'))input.onchange=render;
    byId('expand').onclick=()=>{
        const expand=Boolean(container.querySelector('details:not([open])'));
        for(const d of container.querySelectorAll('details'))d.open=expand;
    };
    byId('reset').onclick=()=>{
        wall.value='Steel';extra.checked=false;reserve.value='15%';
        document.querySelector('input[value="Quartz"]').checked=true;
        all.forEach(r=>r.cost=r.original);render();
    };
    byId('save').onclick=()=>{
        const blob=new Blob([exportRows(budget)],{type:'text/csv;charset=utf-8;'});
        const a=element('a');a.href=URL.createObjectURL(blob);
        a.download='kitchen-'+wall.value.toLowerCase()+(extra.checked&&!extra.disabled?'-partition':'')+'-'+topChoice().toLowerCase()+'.csv';
        document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    };
    let openBefore;
    window.addEventListener('beforeprint',()=>{openBefore=openSections();container.querySelectorAll('details').forEach(d=>d.open=true)});
    window.addEventListener('afterprint',()=>{if(openBefore)container.querySelectorAll('details').forEach(d=>d.open=openBefore.includes(d.dataset.key))});
    render();
}
fetch('./parts-and-costs.csv').then(r=>{if(!r.ok)throw Error('List unavailable');return r.text()}).then(init).catch(()=>{
    byId('error').hidden=false;
    document.querySelector('.calculator').hidden=true;
    document.querySelector('.calculator').style.display='none';
    byId('groups').closest('section').hidden=true;
});
