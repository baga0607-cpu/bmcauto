const assert = require('node:assert/strict');

const white = '#ffffff', navy = '#456489', red = '#b52c3c', green = '#176341';
const palettes = {
  primary: [white,green,green,green,white],
  secondary: [white,navy,navy,navy,white],
  danger: [white,red,red,red,white]
};

// Each role comes from the expected action, independently of its implementation class.
async function checkCommands(page, view, roles, selector='.dialog-commands > button:visible') {
  await page.emulateMedia({colorScheme:'light',reducedMotion:'no-preference'});
  const buttons = view.locator(selector);
  await buttons.first().waitFor();
  assert.equal(await buttons.count(),roles.length,await view.getAttribute('aria-label'));
  const failures=[];
  for(const [index,role] of roles.entries()){
    const b=buttons.nth(index);
    const label=(await b.innerText()).trim();
    const [bg,fg,border,hover,activeInk]=palettes[role];
    await b.scrollIntoViewIfNeeded();
    await page.mouse.move(page.viewportSize().width-1,0);
    const disabled=await b.isDisabled();
    await b.evaluate(el=>el.ownerDocument.activeElement?.blur());
    let restingSize;
    for(const state of ['rest','hover','leave','focus']){
      const over=state==='hover';
      if(state==='leave')await page.mouse.move(page.viewportSize().width-1,0);
      if(over)await b.hover();
      if(state==='focus'&&!disabled){
        await page.keyboard.press('Tab');
        await b.focus();
        assert.equal(await b.evaluate(el=>el.matches(':focus-visible')),true,label);
      }
      const sample=await b.evaluate(async el=>{
        const s=getComputedStyle(el);
        // Reading the current color starts any pending CSS transition.
        void s.backgroundColor;
        await Promise.all(el.getAnimations().map(animation=>animation.finished));
        const canvas=document.createElement('canvas').getContext('2d');
        function hex(color){
          canvas.fillStyle=color;canvas.fillRect(0,0,1,1);
          return '#'+Array.from(canvas.getImageData(0,0,1,1).data).slice(0,3)
            .map(v=>v.toString(16).padStart(2,'0')).join('');
        }
        return {
          palette:[hex(s.backgroundColor),hex(s.color),hex(s.borderTopColor),s.opacity],
          inset:s.outlineStyle==='solid'&&parseFloat(s.outlineWidth)+parseFloat(s.outlineOffset)<=0,
          size:[el.offsetWidth,el.offsetHeight,s.transform], hovered:el.matches(':hover')
        };
      });
      assert.equal(sample.hovered,over,label+' '+state);
      if(state==='focus'&&!disabled)assert.ok(sample.inset,label+' focus must fit inside the button');
      if(state==='rest')restingSize=sample.size;
      else assert.deepEqual(sample.size,restingSize,label+' '+state);
      const actual=sample.palette;
      const active=(over||state==='focus')&&!disabled;
      const expected=[active?hover:bg,active?activeInk:fg,border,disabled?'0.55':'1'];
      if(actual.join()!==expected.join())failures.push({label,state,actual,expected});
    }
    await b.evaluate(el=>el.blur());
  }
  assert.deepEqual(failures,[],await view.innerText());
}
module.exports={checkCommands};
