import { Model } from '@nozbe/watermelondb';
import { field, text, date, readonly } from '@nozbe/watermelondb/decorators';

export default class Party extends Model {
  static table = 'parties';

  @text('name') name!: string;
  @text('phone') phone?: string;
  @field('opening_balance') openingBalance!: number;
  @text('balance_type') balanceType!: string;

  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;
}