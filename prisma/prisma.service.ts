import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    // 1. Create a standard pg Pool
    // const pool = new Pool({ 
    //   connectionString: process.env.DATABASE_URL 
    // });

    const connectionString = `${process.env.DATABASE_URL}`;

    const adapter = new PrismaPg({ connectionString });

    // 2. Wrap it in the Prisma Adapter
    // const adapter = new PrismaPg(pool);

    // 3. Initialize the client with the adapter
    super({ adapter });
  }

  async onModuleInit() {
    // Connect on startup
    await this.$connect();
  }

  async onModuleDestroy() {
    // Close connections gracefully on shutdown
    await this.$disconnect();
  }
}