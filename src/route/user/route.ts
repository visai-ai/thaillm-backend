import { authRequired } from "@/middleware/auth";
import {
  acceptTermsRoute,
  deleteUserRoute,
  getUserSettingRoute,
  ListUsersQuerySchema,
  listUsersRoute,
  setUserActiveRoute,
  setUserActiveSchema,
  setUserRolesRoute,
  setUserRolesSchema,
  updateUserRoute,
  updateUserSchema,
  upsertUserSettingRoute,
} from "@/route/user/schema";
import { AppError, ErrorResponse } from "@/util/error";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Context } from "hono";
import {
  BAD_REQUEST,
  HTTP_STATUS,
  OK,
  UNAUTHORIZED,
} from "../../constants/http-status";
import { userService } from "../../service/userService";
import ErrorMessage from "../../util/ErrorMessage";

const app = new OpenAPIHono();

app.use("/users/:id/accept-terms", authRequired);

app.openapi(acceptTermsRoute, async (c: Context) => {
  try {
    const id = c.req.param("id");
    const user = c.get("user");
    if (!user || user.id !== id) {
      return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
    }
    const updatedUser = await userService.acceptTermsOfUse(id);
    if (!updatedUser) {
      return c.json(
        new ErrorMessage(`User with id ${id} not found`),
        HTTP_STATUS.NOT_FOUND
      );
    }
    // Ensure dob, gender, phone are always string|null
    const userResponse = {
      ...updatedUser,
      dob: updatedUser.dob ?? null,
      gender: updatedUser.gender ?? null,
      phone: updatedUser.phone ?? null,
    };
    return c.json(userResponse, OK);
  } catch (error) {
    return c.json(
      new ErrorMessage("Failed to accept terms of use"),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.use("/users/setting", authRequired);
app.openapi(getUserSettingRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(new ErrorMessage("Unauthorized"), HTTP_STATUS.UNAUTHORIZED);
    }
    const userSetting = await userService.getUserSetting(user.id);
    return c.json(userSetting, OK);
  } catch (error) {
    return c.json(
      new ErrorMessage("Failed to fetch user setting"),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(upsertUserSettingRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user || !user.id) {
      return c.json(new ErrorMessage("Unauthorized"), HTTP_STATUS.UNAUTHORIZED);
    }
    const body = await c.req.json();
    await userService.upsertUserSetting(user.id, body);
    const updatedSetting = await userService.getUserSetting(user.id);
    return c.json(updatedSetting, OK);
  } catch (error) {
    return c.json(
      new ErrorMessage("Failed to upsert user setting"),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.use("/users/:id", authRequired);

app.openapi(deleteUserRoute, async (c: Context) => {
  try {
    const id = c.req.param("id");
    const user = c.get("user");
    if (!user) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }

    const deletedUser = await userService.deleteUser(id, user.id);
    if (!deletedUser) {
      return c.json(
        new ErrorMessage(`User with id ${id} not found`),
        HTTP_STATUS.NOT_FOUND
      );
    }
    return c.json({ message: "User deleted successfully" }, OK);
  } catch (error) {
    if (error instanceof ErrorResponse) {
      if (error.httpStatus === HTTP_STATUS.FORBIDDEN) {
        return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
      }
    }
    return c.json(
      new ErrorMessage("Failed to delete user"),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.use("/users", authRequired);

app.openapi(listUsersRoute, async (c: Context) => {
  const authUser = c.get("user");
  if (!authUser) {
    return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
  }
  const isAdmin = (authUser.roles || []).includes("admin");
  if (!isAdmin) {
    return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
  }

  const parsed = ListUsersQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    const errRes = AppError.BAD_REQUEST;
    errRes.details = parsed.error.errors.map((e) => ({
      field: e.path.join("."),
      message: e.message,
    }));
    errRes.error = "Invalid pagination params";
    return c.json(errRes.toJSON(), BAD_REQUEST);
  }

  const { page, limit, search } = parsed.data;
  const result = await userService.getAllUsersPaginated({
    page,
    limit,
    search,
  });
  return c.json(result, OK);
});

app.use("/users/:id/set-active", authRequired);

app.openapi(setUserActiveRoute, async (c: Context) => {
  try {
    const authUser = c.get("user");
    if (!authUser) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }
    const isAdmin = (authUser.roles || []).includes("admin");
    if (!isAdmin) {
      return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
    }

    const id = c.req.param("id");
    const body = await c.req.json();
    const parseResult = setUserActiveSchema.safeParse(body);
    if (parseResult.success === false) {
      const errRes = AppError.BAD_REQUEST;
      errRes.details = parseResult.error.errors.map((e) => ({
        field: e.path.join("."),
        message: e.message,
      }));
      errRes.error = "Invalid request body";
      return c.json(errRes.toJSON(), BAD_REQUEST);
    }

    const updated = await userService.setUserActive(
      id,
      parseResult.data.isActive,
      authUser.roles || []
    );
    if (!updated) {
      return c.json(
        new ErrorMessage(`User with id ${id} not found`),
        HTTP_STATUS.NOT_FOUND
      );
    }

    const userResponse = {
      ...updated,
      dob: updated.dob ?? null,
      gender: updated.gender ?? null,
      phone: updated.phone ?? null,
    };
    return c.json(userResponse, OK);
  } catch (error) {
    return c.json(
      new ErrorMessage("Failed to set user active status"),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.use("/users/:id/set-roles", authRequired);

app.openapi(setUserRolesRoute, async (c: Context) => {
  try {
    const authUser = c.get("user");
    if (!authUser) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }
    const isAdmin = (authUser.roles || []).includes("admin");
    if (!isAdmin) {
      return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
    }

    const id = c.req.param("id");
    const body = await c.req.json();
    const parseResult = setUserRolesSchema.safeParse(body);
    if (parseResult.success === false) {
      const errRes = AppError.BAD_REQUEST;
      errRes.details = parseResult.error.errors.map((e) => ({
        field: e.path.join("."),
        message: e.message,
      }));
      errRes.error = "Invalid request body";
      return c.json(errRes.toJSON(), BAD_REQUEST);
    }

    const updated = await userService.setUserRoles(
      id,
      parseResult.data.roles,
      authUser.roles || []
    );
    if (!updated) {
      return c.json(
        new ErrorMessage(`User with id ${id} not found`),
        HTTP_STATUS.NOT_FOUND
      );
    }

    const userResponse = {
      ...updated,
      dob: updated.dob ?? null,
      gender: updated.gender ?? null,
      phone: updated.phone ?? null,
    };
    return c.json(userResponse, OK);
  } catch (error) {
    return c.json(
      new ErrorMessage("Failed to set user roles"),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});

app.openapi(updateUserRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    const id = c.req.param("id");
    const body = await c.req.json();

    // validate
    const parseResult = updateUserSchema.safeParse(body);
    if (!parseResult.success) {
      const errRes = AppError.BAD_REQUEST;
      errRes.details = parseResult.error.errors;
      errRes.error = "Invalid request body";
      return c.json(errRes.toJSON(), BAD_REQUEST);
    }
    if (!user) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }
    const updatedUser = await userService.updateUser(
      id,
      parseResult.data,
      user.id
    );
    if (!updatedUser) {
      return c.json(
        new ErrorMessage(`User with id ${body.id} not found`),
        HTTP_STATUS.NOT_FOUND
      );
    }
    // Ensure dob, gender, phone are always string|null
    const userResponse = {
      ...updatedUser,
      dob: updatedUser.dob ?? null,
      gender: updatedUser.gender ?? null,
      phone: updatedUser.phone ?? null,
    };
    return c.json(userResponse, OK);
  } catch (error) {
    if (error instanceof ErrorResponse) {
      if (error.httpStatus === HTTP_STATUS.FORBIDDEN) {
        return c.json(AppError.FORBIDDEN.toJSON(), HTTP_STATUS.FORBIDDEN);
      }
    }
    return c.json(
      new ErrorMessage("Failed to update user"),
      HTTP_STATUS.INTERNAL_SERVER_ERROR
    );
  }
});
export default app;
