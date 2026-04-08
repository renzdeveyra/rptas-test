/*
  Warnings:

  - You are about to drop the column `actual_use` on the `property` table. All the data in the column will be lost.
  - You are about to drop the column `classification` on the `property` table. All the data in the column will be lost.
  - You are about to drop the column `sub_classification` on the `property` table. All the data in the column will be lost.
  - Added the required column `propertyOwnerId` to the `property` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "property" DROP CONSTRAINT "property_owner_id_fkey";

-- DropIndex
DROP INDEX "idx_property_owner";

-- DropIndex
DROP INDEX "idx_property_pin";

-- AlterTable
ALTER TABLE "property" DROP COLUMN "actual_use",
DROP COLUMN "classification",
DROP COLUMN "sub_classification",
ADD COLUMN     "propertyOwnerId" BIGINT NOT NULL;

-- AddForeignKey
ALTER TABLE "property" ADD CONSTRAINT "property_propertyOwnerId_fkey" FOREIGN KEY ("propertyOwnerId") REFERENCES "property_owner"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
