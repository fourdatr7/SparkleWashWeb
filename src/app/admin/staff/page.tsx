import {requireAdmin} from '@/helpers/admin-auth.helper';import {StaffManager} from '@/components/admin/staff-manager';
export default async function StaffPage(){try{await requireAdmin(['SUPER_ADMIN'])}catch{return <p className="rounded-xl bg-white p-6">Only super admins can manage staff accounts.</p>}return <StaffManager/>}
