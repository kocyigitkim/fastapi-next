import { NextContextBase } from "../../NextContext"
import { NextRole, UserRoleStrategy } from "../../structure/NextRole"
import { NextUser } from "../../structure/NextUser"
import { RetrieveUserDelegate } from "../RetrieveUserDelegate"
import crypto from 'crypto'
import bcrypt from 'bcryptjs'

export type EncodePasswordOptions = {
    algorithm: 'sha256' | 'sha512' | 'md5' | 'bcrypt'
    iterations?: number
    bcryptSaltRounds?: number
}

interface RetrieveUserOptions {
    db: any
    userTable: string
    userNameField: string
    passwordField: string
    encryption?: EncodePasswordOptions
    statusField?: string
    desiredStatus?: any
    idField?: string
    emailField?: string
    phoneField?: string
    firstNameField?: string
    lastNameField?: string
    additionalFields?: string[]
    isDeletedField?: string
    isDeletedValue?: any
    conditions?: (ctx: NextContextBase, username: string, password: string) => Promise<boolean>
    userTypeField?: string
    userPassword?: {
        verifyByUserTypeField: {
            [userType: string]: (ctx: NextContextBase, user: NextUser, password: string) => Promise<boolean>;
        }
    },
    role?: {
        strategy?: UserRoleStrategy
        roleId?: {
            /**  role table name */
            roleTable: string
            /**  the field in the role table that contains the role id */
            roleIdField: string
            /**  the field in the role table that contains the role name */
            roleNameField?: string
            /**  the field in the role table that contains the role description */
            roleDescriptionField?: string
            /**  the field in the role table that contains the role permissions */
            rolePermissionsField?: string
            /**  the field in the user table that contains the role id */
            relationField: string
        }
        roleJoin?: {
            /** role table name */
            roleTable: string
            /**  the field in the role table that contains the role id */
            roleIdField: string
            /**  the join table name */
            joinTable: string
            /**  the field in the join table that contains the user id */
            joinUserIdField: string
            /**  the field in the join table that contains the role id */
            joinRoleIdField: string
            /**  the field in the role table that contains the role name */
            joinRoleNameField?: string
            /**  the field in the role table that contains the role description */
            joinRoleDescriptionField?: string
            /**  the field in the role table that contains the role permissions */
            joinRolePermissionsField?: string
            /**  the field in the join table that defines if the role is deleted or not */
            isDeletedField?: string
            /**  the value that defines if the role is deleted or not */
            isDeletedValue?: any
        },
        permission?: {
            /**  permission table name */
            permissionTable: string
            /**  the field in the permission table that contains the permission id */
            permissionIdField: string
            /**  the field in the permission table that contains the permission name */
            permissionNameField: string
        },
        rolePermission?: {
            /**  role permission table name */
            rolePermissionTable: string
            /**  the field in the role permission table that contains the role id */
            rolePermissionRoleIdField: string
            /**  the field in the role permission table that contains the permission id */
            rolePermissionPermissionIdField: string
            /**  the field in the role permission table that defines if the permission is deleted or not */
            isDeletedField?: string
            /**  the value that defines if the permission is deleted or not */
            isDeletedValue?: any
        },
        custom?: (ctx: NextContextBase, user: NextUser) => Promise<NextRole[]>,
    }
}

export async function EncodePassword(password: string, options: EncodePasswordOptions, iterations?: number): Promise<string> {
    let result = password;

    switch (options.algorithm) {
        case "bcrypt":
            // For bcrypt, we generate a hash with the specified salt rounds
            const saltRounds = options.bcryptSaltRounds || 10;
            result = await bcrypt.hash(password, saltRounds);
            break;
        case "sha256":
            result = crypto.createHash("sha256").update(password).digest("hex");
            break;
        case "sha512":
            result = crypto.createHash("sha512").update(password).digest("hex");
            break;
        case "md5":
            result = crypto.createHash("md5").update(password).digest("hex");
            break;
        default:
            result = password;
            break;
    }

    if (options.iterations && options.iterations > (iterations || 0) && options.algorithm !== 'bcrypt') {
        result = await EncodePassword(result, options, (iterations || 0) + 1);
    }

    return result;
}

export async function VerifyPassword(plainPassword: string, hashedPassword: string, options: EncodePasswordOptions): Promise<boolean> {
    if (options.algorithm === 'bcrypt') {
        // For bcrypt, we use the compare function
        return await bcrypt.compare(plainPassword, hashedPassword);
    } else {
        // For other algorithms, we encode the plain password and compare
        const encodedPassword = await EncodePassword(plainPassword, options, 0);
        return encodedPassword === hashedPassword;
    }
}

export class RetrieveUserBuilder {

    public static Build(options: RetrieveUserOptions): RetrieveUserDelegate {
        return async (ctx: NextContextBase, username: string, password: string) => {
            let db = options.db;
            if (typeof db === "function")
                db = db(ctx);
            if (db instanceof Promise)
                db = await db.catch(console.error);

            // Always query by username only, password verification will be done later in the code
            let query = db(options.userTable).select("*").where(options.userNameField, username);

            if (options.isDeletedField) {
                query = query.where(options.isDeletedField, '<>', options.isDeletedValue);
            }

            if (options.statusField) {
                query = query.where(options.statusField, options.desiredStatus);
            }

            const result = await query.first().catch(console.error);

            if (result) {
                // Perform password verification in API logic rather than database query
                const storedPassword = result[options.passwordField];
                let isPasswordValid = false;

                // Check if custom user type verification is configured
                if (options.userTypeField && options.userPassword?.verifyByUserTypeField) {
                    const userType = result[options.userTypeField];
                    const customVerifier = options.userPassword.verifyByUserTypeField?.[userType];
                    
                    if (customVerifier) {
                        // Create temporary user object for custom verification
                        const tempUser = new NextUser();
                        tempUser.id = result[options.idField || "id"];
                        if (options.emailField) tempUser.email = result[options.emailField];
                        if (options.phoneField) tempUser.phone = result[options.phoneField];
                        if (options.firstNameField) tempUser.name = result[options.firstNameField];
                        if (options.lastNameField) tempUser.surname = result[options.lastNameField];
                        if (options.userNameField) tempUser.userName = result[options.userNameField];
                        if (options.userTypeField) tempUser.additionalInfo = { [options.userTypeField]: userType };
                        if(tempUser.additionalInfo){
                            if(options.additionalFields && Array.isArray(options.additionalFields)){
                                options.additionalFields.forEach(field => {
                                    tempUser.additionalInfo![field] = result[field];
                                });
                            }
                        }
                        isPasswordValid = await customVerifier(ctx, tempUser, password);
                    } else {
                        // Fallback to default verification if no custom verifier for this user type
                        if (options.encryption) {
                            isPasswordValid = await VerifyPassword(password, storedPassword, options.encryption);
                        } else {
                            isPasswordValid = password === storedPassword;
                        }
                    }
                } else {
                    // Standard password verification
                    if (options.encryption) {
                        isPasswordValid = await VerifyPassword(password, storedPassword, options.encryption);
                    } else {
                        isPasswordValid = password === storedPassword;
                    }
                }

                if (!isPasswordValid) {
                    return null; // Password verification failed
                }

                const user = new NextUser();
                user.id = result[options.idField || "id"];
                if (options.emailField)
                    user.email = result[options.emailField];
                if (options.phoneField)
                    user.phone = result[options.phoneField];
                if (options.firstNameField)
                    user.name = result[options.firstNameField];
                if (options.lastNameField)
                    user.surname = result[options.lastNameField];
                if (options.userNameField)
                    user.userName = result[options.userNameField];
                if (Array.isArray(options.additionalFields) || options.userTypeField) {
                    user.additionalInfo = {};
                    if (Array.isArray(options.additionalFields)) {
                        options.additionalFields.forEach(field => {
                            user.additionalInfo[field] = result[field];
                        });
                    }
                    if (options.userTypeField) {
                        user.additionalInfo[options.userTypeField] = result[options.userTypeField];
                    }
                }

                if (options.role) {
                    if (options.role.strategy == UserRoleStrategy.RoleId) {
                        var roles = await db(options.role.roleId.roleTable).select("*").where(options.role.roleId.roleIdField, result[options.role.roleId.relationField]).select().catch(console.error);
                        if (Array.isArray(roles)) {
                            var roleIds = roles.map(role => role[options.role.roleId.roleIdField]);
                            var permissions = await db(options.role.rolePermission.rolePermissionTable).select("*").whereIn(options.role.rolePermission.rolePermissionRoleIdField, roleIds).catch(console.error);
                            if (Array.isArray(permissions)) {
                                var permissionIds = permissions.map(permission => permission[options.role.rolePermission.rolePermissionPermissionIdField]);
                                var permissionNames = await db(options.role.permission.permissionTable).select("*").whereIn(options.role.permission.permissionIdField, permissionIds).catch(console.error);
                                if (Array.isArray(permissionNames)) {
                                    // Create lookup maps to optimize nested operations
                                    const permissionMap = new Map(permissionNames.map(p => [p[options.role.permission.permissionIdField], p[options.role.permission.permissionNameField]]));
                                    const permissionsByRole = new Map<any, any[]>();
                                    
                                    // Group permissions by role in a single pass
                                    for (const permission of permissions) {
                                        const roleId = permission[options.role.rolePermission.rolePermissionRoleIdField];
                                        const permissionId = permission[options.role.rolePermission.rolePermissionPermissionIdField];
                                        const permissionName = permissionMap.get(permissionId);
                                        
                                        if (permissionName) {
                                            if (!permissionsByRole.has(roleId)) {
                                                permissionsByRole.set(roleId, []);
                                            }
                                            permissionsByRole.get(roleId).push(permissionName);
                                        }
                                    }
                                    
                                    // Assign permissions to roles
                                    for (const role of roles) {
                                        const roleId = role[options.role.roleId.roleIdField];
                                        role.permissions = permissionsByRole.get(roleId) || [];
                                    }
                                }
                            }
                            user.roles = roles.map(role => {
                                var r = new NextRole();
                                r.id = role[options.role.roleId.roleIdField];
                                r.name = role[options.role.roleId.roleNameField] || role.name;
                                r.description = role[options.role.roleId.roleDescriptionField] || role.description;
                                r.permissions = role[options.role.roleId.rolePermissionsField] || role.permissions;
                                return r;
                            });
                        }
                        else {
                            user.roles = [];
                        }
                    }
                    else if (options.role.strategy == UserRoleStrategy.RoleJoin) {
                        // Join user-role mapping (joinTable) with role table to fetch role fields like name/description
                        let rolesQuery = db(options.role.roleJoin.joinTable)
                            .select(`${options.role.roleJoin.joinTable}.*`)
                            .leftJoin(
                                options.role.roleJoin.roleTable,
                                `${options.role.roleJoin.joinTable}.${options.role.roleJoin.joinRoleIdField}`,
                                `${options.role.roleJoin.roleTable}.${options.role.roleJoin.roleIdField}`
                            )
                            .select(`${options.role.roleJoin.roleTable}.*`)
                            .where(
                                `${options.role.roleJoin.joinTable}.${options.role.roleJoin.joinUserIdField}`,
                                result[options.idField]
                            );

                        if (options.role.roleJoin.isDeletedField) {
                            rolesQuery = rolesQuery.where(
                                `${options.role.roleJoin.joinTable}.${options.role.roleJoin.isDeletedField}`,
                                '<>',
                                options.role.roleJoin.isDeletedValue
                            );
                        }

                        var roles = await rolesQuery.catch(console.error);
                        if (Array.isArray(roles)) {
                            var roleIds = roles.map(role => role[options.role.roleJoin.joinRoleIdField]);
                            var permissions = await db(options.role.rolePermission.rolePermissionTable).select("*")
                                .whereIn(options.role.rolePermission.rolePermissionRoleIdField, roleIds)
                                .where(b => {
                                    if (options.role.rolePermission.isDeletedField) {
                                        b.where(options.role.rolePermission.isDeletedField, '<>', options.role.rolePermission.isDeletedValue);
                                    }
                                    return b;
                                })
                                .catch(console.error);
                            if (Array.isArray(permissions)) {
                                var permissionIds = permissions.map(permission => permission[options.role.rolePermission.rolePermissionPermissionIdField]);
                                var permissionNames = await db(options.role.permission.permissionTable)
                                    .select("*")
                                    .whereIn(options.role.permission.permissionIdField, permissionIds)
                                    .catch(console.error);
                                if (Array.isArray(permissionNames)) {
                                    // Create lookup maps to optimize nested operations
                                    const permissionMap = new Map(permissionNames.map(p => [p[options.role.permission.permissionIdField], p[options.role.permission.permissionNameField]]));
                                    const permissionsByRole = new Map<any, any[]>();
                                    
                                    // Group permissions by role in a single pass
                                    for (const permission of permissions) {
                                        const roleId = permission[options.role.rolePermission.rolePermissionRoleIdField];
                                        const permissionId = permission[options.role.rolePermission.rolePermissionPermissionIdField];
                                        const permissionName = permissionMap.get(permissionId);
                                        
                                        if (permissionName) {
                                            if (!permissionsByRole.has(roleId)) {
                                                permissionsByRole.set(roleId, []);
                                            }
                                            permissionsByRole.get(roleId).push(permissionName);
                                        }
                                    }
                                    
                                    // Assign permissions to roles
                                    for (const role of roles) {
                                        const roleId = role[options.role.roleJoin.joinRoleIdField];
                                        role.permissions = permissionsByRole.get(roleId) || [];
                                    }
                                }
                            }

                            user.roles = roles.map(role => {
                                var r = new NextRole();
                                r.id = role[options.role.roleJoin.joinRoleIdField];
                                r.name = role[options.role.roleJoin.joinRoleNameField] || role.name;
                                r.description = role[options.role.roleJoin.joinRoleDescriptionField] || role.description;
                                r.permissions = role[options.role.roleJoin.joinRolePermissionsField] || role.permissions;
                                return r;
                            });
                        }
                        else {
                            user.roles = [];
                        }
                    }
                    else if (options.role.strategy == UserRoleStrategy.Custom) {
                        user.roles = await options.role.custom(ctx, result);
                    }
                    else {
                        user.roles = [];
                    }
                }

                return user;
            }

            return null;
        }
    }
}
