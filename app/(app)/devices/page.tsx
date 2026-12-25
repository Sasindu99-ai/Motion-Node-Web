import { cookies } from "next/headers";

import { DevicesView } from "@/components/devices/devices-view";
import { getServerMe } from "@/lib/api/auth";
import {
  listServerDeviceModels,
  listServerDevices,
  listServerSensorTypes,
} from "@/lib/api/devices";
import { listServerUsers } from "@/lib/api/users";

export const dynamic = "force-dynamic";

export default async function DevicesPage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  const [me, devices, models, sensorTypes] = await Promise.all([
    getServerMe(cookieHeader),
    listServerDevices(cookieHeader),
    listServerDeviceModels(cookieHeader),
    listServerSensorTypes(cookieHeader),
  ]);

  const isSuperadmin = me?.role === "superadmin";
  const users = isSuperadmin
    ? ((await listServerUsers(cookieHeader)) ?? [])
    : [];

  return (
    <DevicesView
      initialDevices={devices ?? []}
      initialModels={models ?? []}
      sensorTypes={sensorTypes ?? []}
      users={users}
      isSuperadmin={isSuperadmin}
    />
  );
}
