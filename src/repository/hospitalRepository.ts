import { hospital } from "drizzle/schema";
import { db } from "../db";
import { isNull } from "drizzle-orm";

export interface HospitalEntity {
  id: string;
  name: string;
  nameTh: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

class HospitalRepository {
  async listHospitals(): Promise<HospitalEntity[]> {
    const resp = await db
      .select()
      .from(hospital)
      .where(isNull(hospital.deletedAt));

    const hospitals: HospitalEntity[] = resp.map((row) => ({
      id: row.id,
      name: row.name,
      nameTh: row.nameTh,
      address: row.address,
      phone: row.phone,
      email: row.email,
      website: row.website,
      createdAt: row.createdAt ?? "",
      updatedAt: row.updatedAt ?? "",
      deletedAt: row.deletedAt ?? undefined,
    }));
    return hospitals;
  }
}

export const hospitalRepository = new HospitalRepository();
