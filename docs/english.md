# Redstor

[Español](../README.md) · [Source](https://github.com/anotherargyuser/Redstor) · [MIT license](../LICENSE)

Redstor is a self-hosted social media scheduler with a Spanish interface. One administrator can manage multiple accounts. YouTube supports MP4 uploads and comment replies. Mastodon supports text, optional video, mentions and direct posts.

Use **Agregar destinos** to select up to five accounts including the primary account. In demo mode, try Estudio Aurora and Radio Sur. Review the recipients before confirming. Each destination gets a separate encrypted copy and delivery status. Check **Destinos** in Activity and switch accounts to manage individual copies. Direct messages are limited to one account. YouTube requires an MP4 and title.

## Try it without connecting a social account

With Node.js 24 and Git available, run these commands. There are no npm packages to install.

```sh
git clone https://github.com/anotherargyuser/Redstor.git
cd Redstor
node demo.js
```

Open <http://localhost:3000> and enter the temporary key printed in your terminal. Demo posts stay in memory and disappear when you stop the process.

![Redstor demo showing a scheduled post, a draft and the post editor](panel.png)

1. Enter a message in **Texto o descripción**, choose a future date and click **Programar**.
2. Open **Agenda** and click **Volver a borrador** to pause delivery and keep the attachment.
3. In **Actividad**, choose **Editar** to revise the draft. Use **Preparar envío** to schedule it again.
4. Use **Bandeja** to try a simulated reply.

Open **Avanzado** for account connections, scheduling shortcuts, status counts, date filters and compact view. Scheduling shortcuts only fill in the editor. Press **Programar** to queue the post.

## Before connecting accounts

In **Agenda**, select **Ver mes** for a monthly calendar. Pick a date and choose **Usar fecha en el editor** to set the date without sending anything. **Exportar .ics** saves a snapshot of the filtered schedule without post text, account names or attachments. Changes do not sync automatically.

**Duplicar** creates an unscheduled draft. Copies of pending posts retain the attachment. After delivery, only Mastodon text can be reused because the original video is removed. Check the destination, audience and time before confirming a new post.

This is experimental software. The automated tests simulate provider responses. Test with dedicated accounts before relying on live delivery. Native AI assistant integrations are planned. See the [deployment instructions in Spanish](../README.md#desplegar-una-instancia-persistente) for HTTPS, persistent storage and OAuth configuration. Never paste access tokens, login keys or private posts into public issues.

If this helped, [star Redstor](https://github.com/anotherargyuser/Redstor) or [report a problem with the demo](https://github.com/anotherargyuser/Redstor/issues/new).
