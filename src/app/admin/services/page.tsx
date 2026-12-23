import {requirePermission,hasPermission} from '@/helpers/admin-auth.helper';import {ServiceManager} from '@/components/admin/service-manager';
export default async function ServicesPage(){try{const admin=await requirePermission('SERVICES_READ');return <ServiceManager canWrite={hasPermission(admin,'SERVICES_WRITE')}/>}catch{return <p>Access denied.</p>}}
