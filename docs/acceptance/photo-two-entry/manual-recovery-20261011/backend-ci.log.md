检查范围：partial；计划：.runtime/local-ci/20261011-102203-55584/plan.json
▶ repository-safety（日志：.runtime/local-ci/20261011-102203-55584/repository-safety.log）
PASS repository-safety
▶ install-backend（日志：.runtime/local-ci/20261011-102203-55584/install-backend.log）
PASS install-backend
▶ install-frontend（日志：.runtime/local-ci/20261011-102203-55584/install-frontend.log）
PASS install-frontend
▶ prisma（日志：.runtime/local-ci/20261011-102203-55584/prisma.log）
PASS prisma
▶ photo-study-migration（日志：.runtime/local-ci/20261011-102203-55584/photo-study-migration.log）
… photo-study-migration 仍在运行：ok 1 - photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
… photo-study-migration 仍在运行：ok 1 - manual source edits survive reference and provider failures through retry and collection
PASS photo-study-migration
▶ backend-student-learning（日志：.runtime/local-ci/20261011-102203-55584/backend-student-learning.log）
… backend-student-learning 仍在运行：ok 91 - 明确首图指向才查询最初图，从最开始讲新题只使用当前图片
… backend-student-learning 仍在运行：ok 226 - desktop resumes existing partially collected candidates without reuploading their page # SKIP
… backend-student-learning 仍在运行：ok 307 - non-Flash protocol with empty analysis creates source for the same durable reference on crop and page paths
… backend-student-learning 仍在运行：ok 351 - unassigned unbound lessons, archived lessons and non-student actors are rejected
… backend-student-learning 仍在运行：ok 537 - hint-only turn selects narrow guidance without restricting answer grading
… backend-student-learning 仍在运行：ok 537 - hint-only turn selects narrow guidance without restricting answer grading
… backend-student-learning 仍在运行：ok 537 - hint-only turn selects narrow guidance without restricting answer grading
PASS backend-student-learning
▶ backend-build（日志：.runtime/local-ci/20261011-102203-55584/backend-build.log）
PASS backend-build
PASS repository-safety
PASS install-backend
PASS install-frontend
PASS prisma
PASS photo-study-migration
PASS backend-student-learning
PASS backend-build
检查通过，但工作区有未提交改动或测试期间发生变化；未签发提交通过记录。提交后需重新运行。
