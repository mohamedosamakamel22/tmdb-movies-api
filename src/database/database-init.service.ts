import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class DatabaseInitService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DatabaseInitService.name);

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.createExtensions();
    await this.createCustomIndexes();
  }

  private async createExtensions(): Promise<void> {
    // pg_trgm enables GIN-based trigram indexes for fast ILIKE / similarity search
    await this.dataSource.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
    this.logger.log('pg_trgm extension ready');
  }

  private async createCustomIndexes(): Promise<void> {
    // GIN trigram indexes — TypeORM synchronize cannot create these, so we do it here.
    // They make "ILIKE '%keyword%'" queries use an index scan instead of a full seq scan.
    await this.dataSource.query(`
      CREATE INDEX IF NOT EXISTS idx_movies_title_trgm
      ON movies USING gin (title gin_trgm_ops)
    `);

    await this.dataSource.query(`
      CREATE INDEX IF NOT EXISTS idx_movies_overview_trgm
      ON movies USING gin (overview gin_trgm_ops)
    `);

    this.logger.log('GIN trigram indexes ready (title, overview)');
  }
}
