import { GUARDS_METADATA } from '@nestjs/common/constants';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { PermissionGuard } from 'src/auth/permission.guard';
import { PERMISSIONS_KEY } from 'src/auth/permissions.decorator';
import { ChatbotController } from './chatbot.controller';

describe('ChatbotController access', () => {
  const meta = (key: string, method: keyof ChatbotController): unknown =>
    Reflect.getMetadata(key, ChatbotController.prototype[method]);

  it.each([
    'createNode',
    'updateNode',
    'deleteNode',
    'createOption',
    'updateOption',
    'deleteOption',
  ] as const)('requires login and chatbot.create for %s', (method) => {
    expect(meta(GUARDS_METADATA, method)).toEqual([JwtAuthGuard, PermissionGuard]);
    expect(meta(PERMISSIONS_KEY, method)).toEqual(['chatbot.create']);
  });

  it.each(['getAllNodes', 'getNodeByKey', 'menu'] as const)('keeps %s public', (method) => {
    expect(meta(GUARDS_METADATA, method)).toBeUndefined();
  });
});
