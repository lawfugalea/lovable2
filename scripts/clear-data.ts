const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function clearData() {
  try {
    // Delete all PriceOffer records first (dependent)
    const deleteOffers = await prisma.priceOffer.deleteMany({});
    console.log(`Deleted ${deleteOffers.count} PriceOffer records.`);

    // Then delete all PriceProduct records (dependent)
    const deleteProducts = await prisma.priceProduct.deleteMany({});
    console.log(`Deleted ${deleteProducts.count} PriceProduct records.`);

    // Finally, delete all Store records
    const deleteStores = await prisma.store.deleteMany({});
    console.log(`Deleted ${deleteStores.count} Store records.`);

  } catch (error) {
    console.error('Error clearing data:', error);
  } finally {
    await prisma.$disconnect();
  }
}

clearData();