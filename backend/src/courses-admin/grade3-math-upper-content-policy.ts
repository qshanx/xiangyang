/**
 * 人教版三年级上册数学的人工核定课时与知识点键。键对应已审核教材
 * manifest 中的 chapterNo / sectionNo，而不是从 OCR 标题猜测知识点。
 */
export const GRADE3_MATH_UPPER_KNOWLEDGE_POINTS: Record<string, { name: string; description: string; difficulty: number }> = {
  '1/1.1': { name: '从不同位置观察物体', description: '辨认从前、后、左、右等不同位置观察物体时看到的图形。', difficulty: 1 },
  '1/1.2': { name: '根据观察结果辨认图形', description: '依据观察到的图形判断观察位置和物体摆放。', difficulty: 2 },
  '2/2.1': { name: '不含括号的混合运算', description: '掌握乘除法与加减法混合时的运算顺序。', difficulty: 1 },
  '2/2.2': { name: '含小括号的混合运算', description: '掌握含小括号的两级混合运算顺序。', difficulty: 2 },
  '2/2.3': { name: '混合运算解决问题', description: '用两级混合运算表示并解决实际问题。', difficulty: 2 },
  '2/2.4': { name: '混合运算的检验与整理', description: '整理混合运算方法并检查计算结果。', difficulty: 2 },
  '3/3.1': { name: '毫米和分米的认识', description: '认识毫米、分米及其与厘米的关系。', difficulty: 1 },
  '3/3.2': { name: '千米的认识', description: '认识千米并理解千米与米的关系。', difficulty: 1 },
  '3/3.3': { name: '长度单位换算', description: '进行毫米、厘米、分米、米和千米的简单换算。', difficulty: 2 },
  '3/3.4': { name: '长度问题解决', description: '选择合适长度单位并解决实际测量问题。', difficulty: 2 },
  '4/4.1': { name: '曹冲称象的等量替换', description: '从曹冲称象故事中理解等量替换的思考方法。', difficulty: 2 },
  '5/5.1': { name: '整十整百数乘一位数的口算', description: '掌握整十、整百数乘一位数的口算方法。', difficulty: 1 },
  '5/5.2': { name: '两三位数乘一位数的不进位笔算', description: '掌握不进位的多位数乘一位数笔算。', difficulty: 1 },
  '5/5.3': { name: '两三位数乘一位数的进位笔算', description: '掌握一次进位和连续进位的笔算。', difficulty: 2 },
  '5/5.4': { name: '多位数乘一位数的估算', description: '用估算判断多位数乘一位数结果的合理性。', difficulty: 2 },
  '5/5.5': { name: '乘法解决问题', description: '用多位数乘一位数解决数量关系问题。', difficulty: 2 },
  '5/5.6': { name: '乘法单元整理', description: '整理多位数乘一位数的计算与应用。', difficulty: 2 },
  '6/6.1': { name: '数字编码', description: '通过身份证等生活实例认识数字编码表达的信息。', difficulty: 1 },
  '7/7.1': { name: '线段、直线和射线', description: '认识线段、直线、射线及其基本特征。', difficulty: 1 },
  '7/7.2': { name: '角的认识', description: '认识角的组成和角的大小。', difficulty: 1 },
  '7/7.3': { name: '角的分类', description: '认识直角、锐角和钝角。', difficulty: 1 },
  '7/7.4': { name: '画角', description: '借助工具按要求画角。', difficulty: 2 },
  '7/7.5': { name: '线和角的整理', description: '整理线和角的概念与作图方法。', difficulty: 2 },
  '8/8.1': { name: '几分之一', description: '认识几分之一的含义和读写方法。', difficulty: 1 },
  '8/8.2': { name: '几分之几', description: '认识几分之几并理解分子、分母表示的意义。', difficulty: 1 },
  '8/8.3': { name: '同分母分数的简单计算', description: '进行同分母分数的简单加减计算。', difficulty: 2 },
  '8/8.4': { name: '分数的大小比较', description: '比较分子为一或同分母分数的大小。', difficulty: 2 },
  '8/8.5': { name: '分数解决问题', description: '用初步分数知识解决简单实际问题。', difficulty: 2 },
  '8/8.6': { name: '分数单元整理', description: '整理分数初步认识的概念和计算。', difficulty: 2 },
  '9/9.1': { name: '数与代数复习', description: '复习混合运算和多位数乘一位数。', difficulty: 2 },
  '9/9.2': { name: '图形与几何复习', description: '复习观察物体、长度单位、线和角。', difficulty: 2 },
  '9/9.3': { name: '分数复习', description: '复习分数的初步认识与简单计算。', difficulty: 2 },
  '9/9.4': { name: '综合复习', description: '综合运用本册数学知识解决问题。', difficulty: 2 },
}

export function grade3MathUpperKnowledgePoint(chapterNo: number, sectionNo: string) {
  return GRADE3_MATH_UPPER_KNOWLEDGE_POINTS[`${chapterNo}/${sectionNo}`]
}
