import { Model } from '@nozbe/watermelondb';
import { field, text, date, readonly } from '@nozbe/watermelondb/decorators';

export default class Item extends Model {
  static table = 'items';

  @text('name') name!: string;
  @text('code') code?: string;
  @text('category') category?: string;
  @field('sale_price') salePrice!: number;
  @field('purchase_price') purchasePrice!: number;
  @field('current_stock') currentStock!: number;

  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;
}