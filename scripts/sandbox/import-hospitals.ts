import fs from "fs";
import path from "path";
import csvParser from "csv-parser";
import { db } from "@/db"; // Adjust the import path to your database connection
import { hospital } from "drizzle/schema";


async function importHospitals() {
  const csvFilePath = path.resolve(__dirname, "../../seed/csv/hospital_data.csv");

  const hospitals: Array<{
    name: string;
    nameTh: string;
    address: string;
    phone: string;
    email: string;
    website: string;
  }> = [];

  interface HospitalCSVRow {
    ThaiName: string;
    HospitalName: string;
    Province: string;
    Type: string;
    AppointmentPhone: string;
    ContactEmail: string;
    Website: string;
  }

  // Read and parse the CSV file
  await new Promise<void>((resolve, reject) => {
    fs.createReadStream(csvFilePath)
      .pipe(csvParser())
      .on("data", (row: HospitalCSVRow) => {
        hospitals.push({
          name: row.HospitalName,
          nameTh: row.ThaiName, // Add Thai name
          address: `${row.Province}`,
          phone: row.AppointmentPhone,
          email: row.ContactEmail,
          website: row.Website,
        });
      })
      .on("end", resolve)
      .on("error", reject);
  });

  // Perform upsert operation
  for (const hospitalData of hospitals) {
    try {
      await db
        .insert(hospital)
        .values(hospitalData)
        .onConflictDoUpdate({
          target: hospital.name, // Ensure 'name' is unique
          set: {
            nameTh: hospitalData.nameTh, // Update Thai name
            address: hospitalData.address,
            phone: hospitalData.phone,
            email: hospitalData.email,
            website: hospitalData.website,
          },
        });
      console.log(`Upserted: ${hospitalData.name}`);
    } catch (error) {
      console.error(`Failed to upsert: ${hospitalData.name}`, error);
    }
  }

  console.log("Hospital data import completed.");
}

importHospitals()
  .then(() => {
    console.log("Script executed successfully.");
  })
  .catch((error) => {
    console.error("Error executing script:", error);
    process.exitCode = 1;
  });