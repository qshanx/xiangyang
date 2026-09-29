import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentCourseCoachController } from '../src/student/student-course-coach.controller'
const request = { user: { id: 8, activeRole: 'student' } }
function fixture(defaultKnowledgeBaseId: number | null = 46, project = false) {
  const prisma: any = {
    chapter: { findUnique: async () => ({id:561,courseId:57,title:'了解二十四节气',type:'lesson',course:{id:57,status:1,defaultKnowledgeBaseId}}) },
    projectStudent: {findMany:async()=>project?[{projectId:5,assignedAt:new Date('2026-09-01')}]:[]},
    classStudent: {findMany:async()=>[]}, projectClass:{findMany:async()=>[]},
    projectCourse: {findMany:async()=>project?[{projectId:5,courseId:57}]:[]},
    projectKnowledgeBase: {findMany:async()=>project?[{projectId:5,knowledgeBaseId:47,isPrimary:1,createdAt:new Date('2026-09-01')}]:[]},
  }
  let allowed=[46,47,99]
  const catalog: any = {listAvailableForLearner:async({requesterRef}:any)=>{assert.equal(requesterRef,'student:8');return {materials:allowed.map(id=>({contentRef:`knowledge-base:${id}`}))}}}
  return {controller:new StudentCourseCoachController(prisma,catalog),prisma,allow:(ids:number[])=>{allowed=ids}}
}
test('published lesson without knowledge points uses the configured textbook, not unrelated materials',async()=>{
 const {controller}=fixture();const value=await controller.context('lesson:561',request)
 assert.deepEqual(value,{lessonRef:'lesson:561',materials:[{contentRef:'knowledge-base:46'}]})
})
test('assigned course without a default textbook uses only its project bindings',async()=>{
 const {controller}=fixture(null,true);const value=await controller.context('lesson:561',request)
 assert.deepEqual(value.materials,[{contentRef:'knowledge-base:47'}])
})
test('inaccessible or unavailable textbooks cannot leak through the course binding',async()=>{
 const f=fixture();f.allow([99]);assert.deepEqual((await f.controller.context('lesson:561',request)).materials,[])
})
test('unassigned unbound lessons, archived lessons and non-student actors are rejected',async()=>{
 await assert.rejects(fixture(null).controller.context('lesson:561',request))
 const f=fixture();f.prisma.chapter.findUnique=async()=>null
 await assert.rejects(f.controller.context('lesson:561',request))
 await assert.rejects(fixture().controller.context('lesson:561',{user:{id:8,activeRole:'teacher'}}))
 await assert.rejects(fixture().controller.context('lesson:561',request,{kbId:'99'}))
})
