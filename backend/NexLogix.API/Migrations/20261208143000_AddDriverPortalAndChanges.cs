using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace NexLogix.API.Migrations
{
    /// <inheritdoc />
    public partial class AddDriverPortalAndChanges : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "DriverUserId",
                table: "DeliveryRoutes",
                type: "integer",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "DriverAssignmentChanges",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ChangeType = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    Title = table.Column<string>(type: "character varying(160)", maxLength: 160, nullable: false),
                    Summary = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    PreviousValue = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    NewValue = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    Severity = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    Source = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    IsAcknowledged = table.Column<bool>(type: "boolean", nullable: false),
                    AcknowledgedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp without time zone", nullable: false),
                    DriverUserId = table.Column<int>(type: "integer", nullable: true),
                    RouteId = table.Column<int>(type: "integer", nullable: true),
                    ShipmentId = table.Column<int>(type: "integer", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DriverAssignmentChanges", x => x.Id);
                    table.ForeignKey(
                        name: "FK_DriverAssignmentChanges_DeliveryRoutes_RouteId",
                        column: x => x.RouteId,
                        principalTable: "DeliveryRoutes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_DriverAssignmentChanges_Shipments_ShipmentId",
                        column: x => x.ShipmentId,
                        principalTable: "Shipments",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_DriverAssignmentChanges_Users_DriverUserId",
                        column: x => x.DriverUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DeliveryRoutes_DriverUserId",
                table: "DeliveryRoutes",
                column: "DriverUserId");

            migrationBuilder.CreateIndex(
                name: "IX_DriverAssignmentChanges_DriverUserId_IsAcknowledged_CreatedAt",
                table: "DriverAssignmentChanges",
                columns: new[] { "DriverUserId", "IsAcknowledged", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_DriverAssignmentChanges_RouteId",
                table: "DriverAssignmentChanges",
                column: "RouteId");

            migrationBuilder.CreateIndex(
                name: "IX_DriverAssignmentChanges_ShipmentId",
                table: "DriverAssignmentChanges",
                column: "ShipmentId");

            migrationBuilder.AddForeignKey(
                name: "FK_DeliveryRoutes_Users_DriverUserId",
                table: "DeliveryRoutes",
                column: "DriverUserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_DeliveryRoutes_Users_DriverUserId",
                table: "DeliveryRoutes");

            migrationBuilder.DropTable(
                name: "DriverAssignmentChanges");

            migrationBuilder.DropIndex(
                name: "IX_DeliveryRoutes_DriverUserId",
                table: "DeliveryRoutes");

            migrationBuilder.DropColumn(
                name: "DriverUserId",
                table: "DeliveryRoutes");
        }
    }
}
