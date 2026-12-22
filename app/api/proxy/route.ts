import {owner} from '@/server/auth'
import {TutorProxy} from '@/server/proxy'

export async function POST(req:Request) {
  try {
    const user=await owner(req)
    return await new TutorProxy(req,user).run()
  } catch (error) {
    if(error instanceof Response) return error
    // Never serialize provider exceptions, which can contain headers and study data.
    return Response.json({error:'Phiên AI chưa sẵn sàng. Thử kết nối lại trong Cài đặt.'},{status:502})
  }
}
