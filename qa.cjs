const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const url=require('node:url').pathToFileURL(process.cwd()+'/standalone/ResumeMatch.html').href
async function qa(){
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
 const page=await browser.newPage({viewport:{width:1440,height:930},reducedMotion:'reduce'})
 const errors=[];page.on('pageerror',e=>{console.log(e);errors.push(e)})
 page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
 const click=a=>page.locator('[data-act="'+a+'"]:visible').first().click({timeout:2500})
 const tool=async name=>{
  const button=page.getByRole('group',{name:'Match Studio tools'}).getByRole('button',{name,exact:true})
  await button.click({timeout:4500})
  await page.locator('.studioTools [aria-pressed=true][aria-label="'+name+'"]').waitFor({timeout:4500})
  assert.equal(await page.locator('nav [aria-current=page]').innerText(),'Match Studio')
 }
 const checkCloseRing=async()=>{
  const close=page.getByRole('button',{name:'Close dialog'})
  await close.focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  const ring=await close.evaluate(button=>{
   const rect=button.getBoundingClientRect(),style=getComputedStyle(button)
   const handle=button.closest('dialog').querySelector('.grab').getBoundingClientRect()
   return {width:rect.width,height:rect.height,clearance:rect.top-handle.bottom,
    focused:button.matches(':focus-visible'),extent:parseFloat(style.outlineWidth)+parseFloat(style.outlineOffset)}
  })
  assert.ok(ring.focused && ring.extent>0,'Keyboard focus should remain visible')
  assert.equal(ring.width,ring.height,'The close button should stay circular')
  assert.ok(ring.clearance>=ring.extent,'The drag handle must clear the entire close ring')
 }
 const shot=async file=>{if(process.env.QA_DIR)await page.screenshot({path:process.env.QA_DIR+'/'+file+'.png',fullPage:true})}
 await page.goto(url)
 await shot('home')
 assert.deepEqual(await page.locator('nav button').allTextContents(),['Match Studio','Dashboard','Job tracker','Versions'])
 assert.doesNotMatch(await page.locator('#shell').innerText(),/pro preview|upgrade|premium/i)
 await page.emulateMedia({colorScheme:'dark'})
 assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
 await shot('home-dark')
 await page.locator('#appearance input[value=light]').check()
 await page.reload()
 assert.equal(await page.locator('html').getAttribute('data-theme'),'light')
 // Reproduce the file viewer in a dark preview at 668 CSS pixels, on a dark OS.
 await page.setViewportSize({width:668,height:800})
 const outer=await page.addStyleTag({content:'html,body{background:#191919!important;--bg:#191919;color-scheme:dark!important}'})
 for(const mode of ['light','dark','light']){
  await page.locator('#appearance input[value='+mode+']').check()
  const bg=mode==='light'?'rgb(247, 249, 254)':'rgb(11, 17, 32)'
  for(const tab of ['history','jobs','scan']){
   await page.locator('nav [data-value='+tab+']').click()
   const layers=['#shell','#root','footer']
   if(tab!=='scan')layers.push('#root .page')
   for(const selector of layers){
    assert.equal(await page.locator(selector).evaluate(node=>getComputedStyle(node).backgroundColor),bg,tab+' '+selector)
   }
   if(mode==='light'&&tab==='history'){
    assert.equal(await page.locator('.pageTop h1').evaluate(el=>getComputedStyle(el).color),'rgb(16, 28, 56)')
    assert.equal(await page.locator('.pageTop p').evaluate(el=>getComputedStyle(el).color),'rgb(56, 75, 105)')
    await shot('versions-on-dark-viewer')
   }
  }
 }
 await outer.evaluate(el=>el.remove())
 await page.setViewportSize({width:1440,height:930})
 await page.locator('#appearance input[value=dark]').check()
 await page.emulateMedia({colorScheme:'light'})
 assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
 await page.locator('#appearance input[value=system]').check()
 assert.equal(await page.locator('html').getAttribute('data-theme'),'light')
 const checkAccountFit=async(label,floating=false)=>{
  const viewport=page.viewportSize()
  try{
   for(const [width,height] of [[320,568],[375,667],[390,844],[568,320],[844,390],[768,1024],[1280,720]]){
    await page.setViewportSize({width,height})
    const fits=await page.locator('dialog[open]').evaluate((d,floating)=>{
     const size=floating
      ? d.offsetWidth<innerWidth && d.offsetHeight<innerHeight && d.offsetHeight>=innerHeight-30 && d.querySelector('.grab').offsetHeight>=24
      : d.offsetHeight===innerHeight
     return size && d.scrollHeight<=d.clientHeight+1 && d.scrollWidth<=d.clientWidth+1
    },floating)
    assert.ok(fits,`${label} should fit the ${width} × ${height} window`)
   }
  } finally {await page.setViewportSize(viewport)}
 }
 await click('profile')
 await checkAccountFit('Guest settings',true)
 await click('security')
 await checkAccountFit('Guest security',true)
 const back=()=>page.getByRole('button',{name:'Back to settings',exact:true}).click()
 await page.locator('dialog [data-act="privacy"]').click()
 await page.getByRole('button',{name:'Back to Security & data'}).waitFor()
 await page.keyboard.press('Escape')
 assert.equal(await page.locator('dialog :focus').getAttribute('data-act'),'privacy')
 await page.keyboard.press('Escape')
 assert.equal(await page.locator('dialog :focus').getAttribute('data-act'),'security')
 for(const item of ['appearance','help','editName']){
  await page.locator('dialog [data-act="'+item+'"]').click()
  if(item==='appearance')await checkAccountFit('Settings appearance',true)
  if(item==='help'){
   await page.getByRole('button',{name:'Credits',exact:true}).click()
   await page.getByRole('button',{name:'Back to Help'}).click()
  }
  await back()
 }
 await page.locator('dialog [data-act="signIn"]').click()
 await checkAccountFit('Sign in')
 await checkCloseRing()
 await page.locator('#switchAuth').click()
 const testEmail='profile@example.org',password='a synthetic test password'
 await page.locator('#authEmail').fill(testEmail)
 await page.locator('#authPass').fill(password)
 await page.locator('#submitAuth').click()
 await page.locator('#signIn').waitFor({state:'hidden',timeout:4500})
 await click('demo')
 await click('rememberScan')
 await tool('Resume review')
 await page.locator('#draft').fill('Synthetic edits for the storage check')
 await click('profile');await click('signOut')
 await page.locator('#signIn').waitFor({state:'visible'})
 await click('signIn')
 await page.locator('#authEmail').fill(testEmail)
 await page.locator('#authPass').fill(password)
 await page.locator('#submitAuth').click()
 await page.locator('.memorySwitch[aria-checked=true]').waitFor({timeout:4500})
 await tool('Resume review')
 assert.equal(await page.locator('#draft').inputValue(),'Synthetic edits for the storage check')
 await click('profile');await click('signOut')
 await page.locator('#signIn').waitFor({state:'visible'})
 await click('analyze');assert.equal(await page.locator('.invalid').count(),1)
 await click('demo');await page.locator('.report').waitFor();await shot('report')
 await page.getByText('Skills & keywords',{exact:true}).click()
 assert.match(await page.locator('#tabContent').innerText(),/SQL/)
 await click('save');await page.locator('#saveVer [type=submit]').click()
 await click('track')
 await page.locator('#posting').fill('https://careers.northstar.example/jobs/product-designer')
 await page.locator('#posting').press('Enter')
 await page.locator('select.stage').selectOption('Interview')
 await page.reload()
 await page.locator('nav [data-value=jobs]').click();assert.equal(await page.locator('select.stage').inputValue(),'Interview')
 await page.locator('#posting').evaluate(node=>{
   const data=new DataTransfer()
   data.setData('text/plain','https://jobs.example.com/jobs/ui-engineer')
   node.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
 })
 assert.equal(await page.locator('.record').count(),2)
 await page.locator('.linkDrop').evaluate(node=>{
   const data=new DataTransfer()
   data.setData('text/uri-list','https://jobs.example.com/jobs/ui-engineer?utm_source=test')
   node.dispatchEvent(new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true}))
 })
 assert.equal(await page.locator('.record').count(),2)
 await page.locator('nav [data-value=history]').click();await click('restore')
 await tool('Resume review');await shot('studio')
 await click('compare');await shot('compare');await click('close')
 await tool('Interview prep')
 const before=await page.locator('#draft').inputValue()
 await click('practice')
 await page.locator('#answer').fill('I built accessible Figma prototypes and reduced errors by 18%.')
 await page.locator('#feedback').click()
 assert.match(await page.locator('#coaching').innerText(),/Follow-up question/)
 await page.locator('#appendAnswer').click()
 assert.ok((await page.locator('#draft').inputValue()).includes('18%'))
 await click('undoDraft')
 assert.equal(await page.locator('#draft').inputValue(),before)
 await click('profile');await click('security')
 await checkAccountFit('Device security',true)
 await shot('security');await click('close')
 await tool('Cover letter');assert.match(await page.locator('#draft').inputValue(),/Northstar/)
 const got=page.waitForEvent('download');await click('download')
 const doc=await got
 await click('edit')
 const input=page.locator('#file')
 await input.setInputFiles({name:'draft.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:fs.readFileSync(await doc.path())})
 await page.waitForFunction(()=>document.querySelector('.fname')?.textContent==='draft.docx',null,{timeout:4000})
 if(process.env.TESTPDF){
 await input.setInputFiles(process.env.TESTPDF)
 await page.waitForFunction(()=>document.querySelector('.fname')?.textContent.endsWith('pdf'),null,{timeout:7000})
 }
 await click('backToStudio')
 await page.reload()
 for(const [width,height] of [[320,568],[375,667],[390,844],[768,1024],[1280,720]]){
  await page.setViewportSize({width,height})
  assert.ok(await page.locator('main [data-act=analyze]').evaluate(button=>
   button.getBoundingClientRect().bottom+scrollY<=innerHeight &&
   document.documentElement.scrollWidth<=innerWidth
  ),'Scan action fits on '+width+'×'+height)
 }
 await page.setViewportSize({width:390,height:844})
 assert.ok(await page.locator('button.drop').evaluate(button=>{
  const box=button.getBoundingClientRect()
  return [...button.children].filter(child=>child.getClientRects().length).every(child=>{
   const bounds=child.getBoundingClientRect()
   return bounds.top>=box.top+6 && bounds.bottom<=box.bottom-6
  })
 }),'Mobile upload contents must fit inside the dashed border')
 await shot('mobile');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await click('text')
 const cv='Alex Example\nExperience\nBuilt web applications for 12 clients.'
 await page.locator('#resume').fill(cv)
 await click('analyze')
 await page.locator('#atsScore').waitFor()
 assert.equal(await page.locator('.studioTools button').count(),4)
 await click('targetJob')
 await page.locator('#targetText').fill('Engineer at Example\nBuild web applications with Python and SQL.')
 await page.locator('#targetForm [type=submit]').click()
 await page.locator('.report').waitFor()
 assert.equal(await page.locator('.studioTools button').count(),5)
 await tool('Resume review')
 await page.locator('#draft').fill(cv+'\nBuilt a Python and SQL reporting pipeline.')
 await tool('Match report')
 assert.match(await page.locator('.overall').innerText(),/from original/)
 await shot('mobile-report')
 for(const width of [320,375,390,768,960]){
  await page.setViewportSize({width,height:844})
  assert.ok(await page.locator('.overall .ring strong,.overall .ring small').evaluateAll(items=>
   items.length===2 && items.every(item=>item.offsetHeight<=Math.ceil(parseFloat(getComputedStyle(item).lineHeight)))
  ),'Score digits stay together at '+width+'px')
  assert.ok(await page.locator('.studioTools, .tabs, nav, .pageTop').evaluateAll(items=>items.every(x=>x.scrollWidth<=x.clientWidth+1)),String(width))
 }
 await tool('Resume review')
 await click('compare')
 await page.locator('.compareMeasures').waitFor()
 for(const width of [320,375,390]){
  await page.setViewportSize({width,height:844})
  const scores=await page.locator('.compareMeasure strong').evaluateAll(items=>items.map(x=>({
   lines:x.getBoundingClientRect().height/parseFloat(getComputedStyle(x).lineHeight),
   fits:x.parentElement.scrollWidth<=x.parentElement.clientWidth+1
  })))
  assert.equal(scores.length,2)
  assert.ok(scores.every(score=>score.lines<1.1&&score.fits),'Readable comparison scores at '+width+'px')
 }
 await click('close')
 await tool('Cover letter')
 await page.locator('#draft').fill('This custom opening should survive navigation.')
 await page.locator('nav [data-value=jobs]').click()
 await page.locator('nav [data-value=scan]').click()
 assert.equal(await page.locator('#draft').inputValue(),'This custom opening should survive navigation.')
 await click('revertDraft')
 assert.notEqual(await page.locator('#draft').inputValue(),'This custom opening should survive navigation.')
 await click('undoDraft')
 assert.equal(await page.locator('#draft').inputValue(),'This custom opening should survive navigation.')
 await page.getByRole('button',{name:'More',exact:true}).click()
 await click('edit')
 await page.locator('#job').fill('A different job that should be discarded.')
 await click('backToStudio')
 assert.equal(await page.locator('#draft').inputValue(),'This custom opening should survive navigation.')
 await page.getByRole('button',{name:'More',exact:true}).click()
 await click('reset')
 await click('yes')
 await page.reload()
 await click('appearance')
 await checkCloseRing()
 await page.locator('dialog input[value=dark]').check()
 await page.locator('dialog .primary').click()
 assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
 await shot('mobile-dark')
 await click('help');await shot('help')
 const grab=await page.locator('.grab').boundingBox()
 await page.mouse.move(170,grab.y+14);await page.mouse.down();await page.mouse.move(170,grab.y+415,{steps:14});await page.mouse.up()
 assert.equal(await page.locator('dialog[open]').count(),0)
 await page.emulateMedia({reducedMotion:'no-preference'})
 await click('help');await page.waitForTimeout(380);await page.keyboard.press('Escape');await page.waitForTimeout(500)
 assert.equal(await page.locator('dialog[open]').count(),0)
 assert.deepEqual(errors,[]);console.log('Browser checks passed')
 }finally{await browser.close()}
}
qa().catch(err=>{console.error(err);process.exitCode=1})
