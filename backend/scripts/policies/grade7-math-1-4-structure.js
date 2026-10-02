/** Source-checked transcription of physical pages 40–42; independent pending human review. */
module.exports = function sample(base, rawPages) {
 const blocks=[]; const figures=[]
 const b=(page,role,column,text,fs=[])=>{const key=`1-4:p${page}:b${blocks.length+1}`;blocks.push({key,pageNumber:page,role,column,text,sourceText:rawPages.find(p=>p.pageNumber===page).text,figureKeys:fs,state:'source_checked'});return key}
 const f=(key,page,caption,labels,region)=>figures.push({key,pageNumber:page,caption,labels,region,state:'source_checked'})
 f('1-4:fig1-40',40,'图1-40',[],[410,490,440,425]);f('1-4:fig1-41',40,'图1-41',[],[175,1260,900,215]);
 f('1-4:fig1-42',41,'图1-42',['A','B','C','D','E'],[915,285,230,245]);f('1-4:inclass1',41,'随堂练习第1题',['M','N','A','B','C'],[815,1218,275,305]);
 f('1-4:exercise1',42,'习题1.4.1第1题',['A','B'],[845,355,285,180]);f('1-4:exercise2',42,'习题1.4.1第2题',['A','B','C','D'],[292,910,255,180]);f('1-4:exercise3',42,'习题1.4.1第3题',['A','B','C','D','E','F','G'],[673,812,290,400]);
 const story=b(40,'activity','故事与测量活动','一位经历过战争的老人讲述了这样一个故事：\n\n在一次战役中，我军阵地与敌军碉堡隔河相望（如图1-40）。为了炸掉这个碉堡，需要知道碉堡与我军阵地的距离。在不能过河测量又没有任何测量工具的情况下，一名战士想出来这样一个办法：如图1-41，他面向碉堡的方向站好，调整帽子，使视线通过帽檐正好落在碉堡的底部；然后，他转过一个角度，保持刚才的姿态，这时视线落在了自己所在岸的某一点上；接着，他用步测的办法量出自己与那个点的距离，这个距离就是他与碉堡间的距离。\n\n（1）按这名战士的方法，找出教室或操场上与你距离相等的两个点，并通过测量加以验证。\n（2）你能解释其中的道理吗？',['1-4:fig1-40','1-4:fig1-41'])
 const activity=b(41,'activity','尝试·思考','如图1-42所示，A，B两点分别位于一个池塘的两端，小丽想用绳子测量A，B间的距离，但绳子不够长，一位叔叔帮她出了这样一个主意：先在地上取一个可以直接到达A点和B点的点C，连接AC并延长到D，使CD=CA；连接BC并延长到E，使CE=CB；连接DE并测量出它的长度，DE的长度就是A，B间的距离。\n\n你能说明其中的道理吗？',['1-4:fig1-42'])
 const proof=b(41,'explanation','尝试·思考 · 小丽的推理','小丽是这样想的：\n\n在△ABC和△DEC中，\n因为AC=DC，∠ACB=∠DCE，BC=EC，\n所以△ABC≌△DEC。\n所以AB=DE。\n\n你能说出小丽每一步的理由吗？',['1-4:fig1-42'])
 const inclass=b(41,'exercise','随堂练习','1. 电线杆MN直立在水平的地面上，缆绳AB，AC将它加固（如图）。小明测得BN=CN后，就说缆绳AB，AC的长一定相等。请说明理由。',['1-4:inclass1'])
 const q1=b(42,'exercise','习题1.4.1 · 知识技能','1. 如图，一条输电线路需跨越一个池塘，池塘两侧A，B处各立有一根电线杆，但利用现有皮尺无法直接量出A，B间的距离。请你设计一个方案，测出A，B间的距离，并说明理由。',['1-4:exercise1'])
 const q2=b(42,'exercise','习题1.4.1 · 问题解决','2. 如图，把两根钢条AB，CD的中点连在一起，可以做成一个测量工件内槽宽的工具（卡钳）。只要量得AC的长度，就可知工件的内径BD是否符合标准。你能说明其中的道理吗？与同伴进行交流。',['1-4:exercise2'])
 const q3=b(42,'exercise','习题1.4.1 · 问题解决','3. 要解决本节“尝试·思考”中的问题，还可以用下面的方法：如图所示，要测量A，B两点间的距离，可以在AB的垂线BF上取两点C，D，使DC=BC，再过点D作出BF的垂线DG，并在DG上找一点E，使A，C，E在同一条直线上，这时测得的DE的长度就是A，B两点间的距离。你能说出这是为什么吗？',['1-4:exercise3'])
 const q4=b(42,'exercise','习题1.4.1 · 问题解决','4. 利用全等三角形测距离的道理是什么？这种方法还可以用于哪些场景？')
 return {...base,blocks,figures,knowledgePoints:[{key:'1-4:kp:corresponding-sides',name:'全等三角形的对应边相等',blockKeys:[activity,proof],state:'pending'},{key:'1-4:kp:transfer-distance',name:'构造全等三角形，将不可直接测量的距离转移',blockKeys:[activity,proof],state:'pending'}],questions:[inclass,q1,q2,q3,q4].map((key,i)=>({key:`1-4:q:${i}`,originalNumber:i===0?'1':String(i),column:blocks.find(b=>b.key===key).column,blockKeys:[key],knowledgePointKeys:i===0||i===2?['1-4:kp:corresponding-sides']:['1-4:kp:corresponding-sides','1-4:kp:transfer-distance'],relationState:'needs_review',answerState:'missing',scoreable:false})),issues:['对照原页修订正文和图文边界，仍待指定审核员人工确认。','两个知识点候选的粒度、逐题关联均待人工确认；原书没有本节习题答案，所有题不可评分。','故事中的两个测量子问保留为活动，没有混算成正式练习。']}
}
