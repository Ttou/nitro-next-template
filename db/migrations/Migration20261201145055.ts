import { Migration } from '@mikro-orm/migrations';

export class Migration20261201145055 extends Migration {

  override name = 'Migration20261201145055';

  override up(): void | Promise<void> {
    this.addSql(`alter table \`sys_dict_data\` drop index \`sys_dict_data_dict_type_dict_value_index\`;`);
    this.addSql(`alter table \`sys_dict_data\` add unique \`sys_dict_data_dict_type_dict_value_unique\` (\`dict_type\`, \`dict_value\`);`);

    this.addSql(`alter table \`sys_dict_type\` add unique \`sys_dict_type_dict_type_unique\` (\`dict_type\`);`);

    this.addSql(`alter table \`sys_user\` add unique \`sys_user_email_unique\` (\`email\`);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table \`sys_dict_data\` drop index \`sys_dict_data_dict_type_dict_value_unique\`;`);
    this.addSql(`alter table \`sys_dict_data\` add index \`sys_dict_data_dict_type_dict_value_index\` (\`dict_type\`, \`dict_value\`);`);

    this.addSql(`alter table \`sys_dict_type\` drop index \`sys_dict_type_dict_type_unique\`;`);

    this.addSql(`alter table \`sys_user\` drop index \`sys_user_email_unique\`;`);
  }

}
