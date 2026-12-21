import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  canUserMutateFunnels,
  claimInitialOwnerAccount,
  createTeamAccount,
  deleteTeamAccount,
  getAuthStatus,
  loginWithCredentials,
  resetAuthStoreForTests,
  setRequireLoginFlag,
  updateTeamAccount,
  userCanAccessBrand,
  userCanAccessCompany,
  userCanAccessFunnel,
} from '../src/server/auth.ts';

describe('Editable multi-user access scopes & RBAC', () => {
  beforeEach(() => {
    resetAuthStoreForTests();
  });

  afterEach(() => {
    resetAuthStoreForTests();
  });

  it('creates a restricted user and updates scopes, password, role, and active state later', () => {
    const owner = claimInitialOwnerAccount({
      name: 'Owner',
      email: 'owner@example.com',
      password: 'owner-password',
    });

    const user = createTeamAccount({
      name: 'Maria',
      email: 'maria@example.com',
      password: 'initial-password',
      role: 'sales',
      accessMode: 'restricted',
      companyIds: ['comp-1'],
      brandIds: ['brand-2'],
      funnelIds: ['fun-9'],
    });

    expect(user.accessMode).toBe('restricted');
    expect(user.companyIds).toEqual(['comp-1']);
    expect(user.brandIds).toEqual(['brand-2']);
    expect(user.funnelIds).toEqual(['fun-9']);

    // Scope checks
    expect(userCanAccessCompany(user, 'comp-1')).toBe(true);
    expect(userCanAccessCompany(user, 'comp-2')).toBe(false);
    expect(userCanAccessBrand(user, 'brand-1', 'comp-1')).toBe(true); // inherited from comp-1
    expect(userCanAccessBrand(user, 'brand-2', 'comp-2')).toBe(true);
    expect(userCanAccessBrand(user, 'brand-3', 'comp-2')).toBe(false);
    expect(userCanAccessFunnel(user, { id: 'fun-9' })).toBe(true);
    expect(userCanAccessFunnel(user, { id: 'fun-1', companyId: 'comp-1' })).toBe(true);
    expect(userCanAccessFunnel(user, { id: 'fun-2', brandId: 'brand-2' })).toBe(true);
    expect(userCanAccessFunnel(user, { id: 'fun-x', companyId: 'comp-2', brandId: 'brand-3' })).toBe(false);
    expect(canUserMutateFunnels(user)).toBe(false);

    // Edit user later: swap access to ONLY funnel fun-7, promote to manager, reset password
    const edited = updateTeamAccount(user.id, {
      name: 'Maria Silva',
      email: 'maria.silva@example.com',
      password: 'new-strong-password',
      role: 'manager',
      accessMode: 'restricted',
      companyIds: [],
      brandIds: [],
      funnelIds: ['fun-7'],
    });

    expect(edited).not.toBeNull();
    expect(edited!.name).toBe('Maria Silva');
    expect(edited!.email).toBe('maria.silva@example.com');
    expect(edited!.role).toBe('manager');
    expect(userCanAccessFunnel(edited!, { id: 'fun-7' })).toBe(true);
    expect(userCanAccessFunnel(edited!, { id: 'fun-9' })).toBe(false);
    expect(userCanAccessCompany(edited!, 'comp-1')).toBe(false);
    expect(canUserMutateFunnels(edited!)).toBe(true);

    // Password reset takes effect immediately
    expect(loginWithCredentials({ email: 'maria.silva@example.com', password: 'initial-password' })).toBeNull();
    expect(loginWithCredentials({ email: 'maria.silva@example.com', password: 'new-strong-password' })).not.toBeNull();

    // Empty restricted scope means zero access (not full access)
    const zeroAccess = updateTeamAccount(user.id, {
      accessMode: 'restricted',
      companyIds: [],
      brandIds: [],
      funnelIds: [],
    });
    expect(userCanAccessCompany(zeroAccess!, 'comp-1')).toBe(false);
    expect(userCanAccessFunnel(zeroAccess!, { id: 'fun-7' })).toBe(false);

    // Deactivating blocks login
    updateTeamAccount(user.id, { active: false });
    expect(loginWithCredentials({ email: 'maria.silva@example.com', password: 'new-strong-password' })).toBeNull();

    // Owner cannot be deleted as self or last owner
    expect(() => deleteTeamAccount(owner.user.id, owner.user.id)).toThrow();
    expect(() => deleteTeamAccount(owner.user.id)).toThrow();
    expect(() => updateTeamAccount(owner.user.id, { role: 'viewer' })).toThrow();
    expect(() => updateTeamAccount(owner.user.id, { active: false })).toThrow();

    // Team member can be deleted
    expect(deleteTeamAccount(user.id, owner.user.id)).toBe(true);
    setRequireLoginFlag(true);
    expect(getAuthStatus(owner.user).accounts).toHaveLength(1);
    expect(getAuthStatus(null).accounts).toHaveLength(0);
  });

  it('grants full access when accessMode is all or role is owner', () => {
    const owner = claimInitialOwnerAccount({
      name: 'Admin',
      email: 'admin@example.com',
      password: 'admin-password',
    });
    expect(userCanAccessCompany(owner.user, 'any-comp')).toBe(true);
    expect(userCanAccessBrand(owner.user, 'any-brand')).toBe(true);
    expect(userCanAccessFunnel(owner.user, { id: 'any-funnel' })).toBe(true);

    const viewer = createTeamAccount({
      name: 'Viewer',
      email: 'viewer@example.com',
      password: 'viewer-password',
      role: 'viewer',
      accessMode: 'all',
    });
    expect(userCanAccessFunnel(viewer, { id: 'any-funnel' })).toBe(true);
    expect(canUserMutateFunnels(viewer)).toBe(false);
  });
});
