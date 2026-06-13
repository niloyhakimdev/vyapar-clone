import { Model } from '@nozbe/watermelondb';
import { field, text, date, readonly, relation } from '@nozbe/watermelondb/decorators';
import Party from './Party';

export default class Transaction extends Model {
  static table = 'transactions';

  @text('type') type!: string;
  @field('total_amount') totalAmount!: number;
  @field('paid_amount') paidAmount!: number;
  @field('balance_due') balanceDue!: number;
  @text('payment_method') paymentMethod!: string;
  @date('date') date!: Date;

  // Relation with Party Table
  @relation('parties', 'party_id') party!: Party;

  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;
}